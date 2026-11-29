import { canPlayQuality, pickQuality } from '../audio/quality';
import { dbClear, dbDelete, dbPut } from '../lib/db';
import { createStore, persistedStore, useStore } from '../lib/store';
import { loadLyrics } from '../lyrics/cache';
import type { Quality, Track } from '../types';
import { settingsStore } from './settings';
import { toast } from './ui';

export interface DownloadMeta {
  quality: Quality;
  size: number;
  savedAt: number;
}
export interface DownloadRecord extends DownloadMeta {
  id: string;
  blob: Blob;
}

export const downloadsStore = persistedStore<{ items: Record<string, DownloadMeta> }>('hi360.downloads.v1', { items: {} });
export const progressStore = createStore<{ progress: Record<string, number> }>({ progress: {} });

export const useDownloads = <S,>(sel: (s: { items: Record<string, DownloadMeta> }) => S) => useStore(downloadsStore, sel);
export const useProgress = (id: string) => useStore(progressStore, (s) => s.progress[id]);

function setProgress(id: string, v: number | null) {
  const p = { ...progressStore.get().progress };
  if (v == null) delete p[id];
  else p[id] = v;
  progressStore.set({ progress: p });
}

/** Web downloads are limited to the small AAC/Ogg files; FLAC stays streaming-only here. */
export async function downloadTrack(track: Track): Promise<void> {
  if (downloadsStore.get().items[track.id] || progressStore.get().progress[track.id] != null) return;
  const choice = pickQuality(
    track,
    settingsStore.get().downloadQuality,
    { cellular: false, saveData: false },
    canPlayQuality,
    ['flac16', 'flac24'],
  );
  if (!choice) {
    toast('No downloadable file for this track on web');
    return;
  }
  setProgress(track.id, 0);
  try {
    const res = await fetch(choice.url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0;
    let blob: Blob;
    if (res.body) {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let got = 0;
      let lastPct = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          got += value.length;
          if (total) {
            const pct = got / total;
            if (pct - lastPct >= 0.02) {
              lastPct = pct;
              setProgress(track.id, Math.min(0.99, pct));
            }
          }
        }
      }
      blob = new Blob(chunks as BlobPart[], { type: res.headers.get('content-type') || 'audio/mp4' });
    } else {
      blob = await res.blob();
    }
    const rec: DownloadRecord = { id: track.id, quality: choice.quality, size: blob.size, savedAt: Date.now(), blob };
    const ok = await dbPut('downloads', track.id, rec);
    if (!ok) throw new Error('storage');
    downloadsStore.set({
      items: { ...downloadsStore.get().items, [track.id]: { quality: rec.quality, size: rec.size, savedAt: rec.savedAt } },
    });
    void loadLyrics(track, 'low'); // lyrics travel with the download
    toast(`Downloaded “${track.title}”`);
  } catch (e) {
    toast(e instanceof Error && e.message === 'storage' ? 'Not enough storage space' : 'Download failed');
  } finally {
    setProgress(track.id, null);
  }
}

export async function removeDownload(id: string) {
  await dbDelete('downloads', id);
  const items = { ...downloadsStore.get().items };
  delete items[id];
  downloadsStore.set({ items });
}

export async function clearDownloads() {
  await dbClear('downloads');
  downloadsStore.set({ items: {} });
}

export const downloadsTotalBytes = () =>
  Object.values(downloadsStore.get().items).reduce((n, d) => n + d.size, 0);
