import { useEffect, useState } from 'react';
import { LYRICS_MISS_TTL_MS } from '../config';
import { dbClear, dbGet, dbPut } from '../lib/db';
import type { Track } from '../types';
import { fetchLyrics, type FetchedLyrics } from './lrclib';

export interface LyricsRecord extends FetchedLyrics {
  id: string;
  fetchedAt: number;
}

const mem = new Map<string, LyricsRecord>();
const inflight = new Map<string, Promise<LyricsRecord | null>>();

interface Job {
  track: Track;
  resolve: (r: LyricsRecord | null) => void;
}
const jobs: Job[] = [];
let pumping = false;
const GAP_MS = 350; // lyrics host asks for sequential, polite requests

const fresh = (r: LyricsRecord) => r.status !== 'none' || Date.now() - r.fetchedAt < LYRICS_MISS_TTL_MS;

async function pump() {
  if (pumping) return;
  pumping = true;
  while (jobs.length) {
    const job = jobs.shift()!;
    try {
      const data = await fetchLyrics(job.track);
      const rec: LyricsRecord = { ...data, id: job.track.id, fetchedAt: Date.now() };
      mem.set(rec.id, rec);
      void dbPut('lyrics', rec.id, rec);
      job.resolve(rec);
    } catch {
      job.resolve(null); // network/server problem: do not cache
    }
    await new Promise((r) => setTimeout(r, GAP_MS));
  }
  pumping = false;
}

export function getMemoryLyrics(id: string): LyricsRecord | null {
  return mem.get(id) ?? null;
}

export async function loadLyrics(track: Track, priority: 'high' | 'low' = 'low'): Promise<LyricsRecord | null> {
  const m = mem.get(track.id);
  if (m && fresh(m)) return m;
  const stored = await dbGet<LyricsRecord>('lyrics', track.id);
  if (stored && fresh(stored)) {
    mem.set(track.id, stored);
    return stored;
  }
  const running = inflight.get(track.id);
  if (running) return running;
  const p = new Promise<LyricsRecord | null>((resolve) => {
    const job: Job = { track, resolve };
    if (priority === 'high') jobs.unshift(job);
    else jobs.push(job);
  }).finally(() => inflight.delete(track.id));
  inflight.set(track.id, p);
  void pump();
  return p;
}

export function prefetchLyrics(tracks: Track[]) {
  tracks.forEach((t, i) => void loadLyrics(t, i === 0 ? 'high' : 'low'));
}

export async function clearLyricsCache() {
  mem.clear();
  await dbClear('lyrics');
}

export type LyricsView =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; record: LyricsRecord };

export function useLyrics(track: Track | null | undefined): LyricsView {
  const [view, setView] = useState<LyricsView>({ status: 'idle' });
  const id = track?.id;
  useEffect(() => {
    if (!track) {
      setView({ status: 'idle' });
      return;
    }
    const cached = mem.get(track.id);
    if (cached && fresh(cached)) {
      setView({ status: 'ready', record: cached });
      return;
    }
    let cancelled = false;
    setView({ status: 'loading' });
    loadLyrics(track, 'high').then((rec) => {
      if (!cancelled) setView(rec ? { status: 'ready', record: rec } : { status: 'error' });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return view;
}
