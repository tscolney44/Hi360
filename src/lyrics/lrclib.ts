import { LYRICS_BASE } from '../config';
import type { Track } from '../types';
import { stripTimestamps } from './lrc';

export interface FetchedLyrics {
  status: 'found' | 'none' | 'instrumental';
  plain: string | null;
  synced: string | null;
}

interface LrclibItem {
  duration?: number | null;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

async function getJson(path: string, params: Record<string, string>): Promise<unknown | null> {
  const res = await fetch(`${LYRICS_BASE}${path}?${new URLSearchParams(params).toString()}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`lyrics http ${res.status}`);
  return res.json();
}

function toResult(item: LrclibItem): FetchedLyrics {
  const synced = item.syncedLyrics?.trim() || null;
  const plain = item.plainLyrics?.trim() || (synced ? stripTimestamps(synced) : null);
  if (item.instrumental && !synced && !plain) return { status: 'instrumental', plain: null, synced: null };
  if (!synced && !plain) return { status: 'none', plain: null, synced: null };
  return { status: 'found', plain, synced };
}

const cleanTitle = (t: string) => t.replace(/\s*[([](?:feat|ft|with)\.?[^)\]]*[)\]]/gi, '').trim();

/** Network errors throw (not cached); a genuine "no lyrics" answer resolves with status 'none'. */
export async function fetchLyrics(track: Track): Promise<FetchedLyrics> {
  const artist = track.artist || track.albumArtist || '';
  const base: Record<string, string> = { track_name: track.title, artist_name: artist };
  if (track.album) base.album_name = track.album;
  if (track.durationSec) base.duration = String(Math.round(track.durationSec));

  const exact = (await getJson('/api/get', base)) as LrclibItem | null;
  if (exact) return toResult(exact);

  const search = (await getJson('/api/search', {
    track_name: cleanTitle(track.title),
    artist_name: artist,
  })) as LrclibItem[] | null;
  if (Array.isArray(search) && search.length) {
    const dur = track.durationSec ?? 0;
    const ok = search.filter((s) => !dur || !s.duration || Math.abs(s.duration - dur) <= 4);
    const best = ok.find((s) => s.syncedLyrics) ?? ok.find((s) => s.plainLyrics) ?? ok.find((s) => s.instrumental);
    if (best) return toResult(best);
  }
  return { status: 'none', plain: null, synced: null };
}
