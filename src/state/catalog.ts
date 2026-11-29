import { SYNC_STALE_MS } from '../config';
import { fetchCatalog } from '../data/api';
import { buildIndex, type Index } from '../data/catalog';
import { dbClear, dbGet, dbPut } from '../lib/db';
import { createStore, useStore } from '../lib/store';
import type { ArtistInfo, Track } from '../types';

export interface CatalogState {
  status: 'loading' | 'ready' | 'error';
  index: Index | null;
  version: string | null;
  offline: boolean;
  syncing: boolean;
  error: string | null;
  lastSync: number;
  warnings: number;
  generatedAt: string | null;
}

export const catalogStore = createStore<CatalogState>({
  status: 'loading',
  index: null,
  version: null,
  offline: false,
  syncing: false,
  error: null,
  lastSync: 0,
  warnings: 0,
  generatedAt: null,
});

interface Cached {
  version: string;
  generatedAt: string | null;
  tracks: Track[];
  artists: ArtistInfo[];
  warnings: number;
}

export const useIndex = (): Index | null => useStore(catalogStore, (s) => s.index);

export async function initCatalog() {
  const cached = await dbGet<Cached>('kv', 'catalog');
  if (cached && Array.isArray(cached.tracks)) {
    catalogStore.set({
      status: 'ready',
      index: buildIndex(cached.tracks, cached.artists ?? []),
      version: cached.version,
      generatedAt: cached.generatedAt,
      warnings: cached.warnings ?? 0,
      offline: true,
    });
  }
  await syncCatalog();
}

export async function syncCatalog(force = false) {
  const s = catalogStore.get();
  if (s.syncing) return;
  catalogStore.set({ syncing: true });
  try {
    const res = await fetchCatalog(force ? null : s.version);
    if (res.unchanged && catalogStore.get().index) {
      catalogStore.set({ offline: false, lastSync: Date.now(), syncing: false, error: null });
      return;
    }
    const tracks = res.tracks ?? [];
    const artists = res.artists ?? [];
    const warnings = res.warnings?.length ?? 0;
    catalogStore.set({
      status: 'ready',
      index: buildIndex(tracks, artists),
      version: res.version ?? null,
      generatedAt: res.generatedAt ?? null,
      warnings,
      offline: false,
      lastSync: Date.now(),
      syncing: false,
      error: null,
    });
    void dbPut('kv', 'catalog', { version: res.version ?? '', generatedAt: res.generatedAt ?? null, tracks, artists, warnings } satisfies Cached);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Could not load the catalog';
    if (catalogStore.get().index) catalogStore.set({ offline: true, syncing: false });
    else catalogStore.set({ status: 'error', error: msg, syncing: false });
  }
}

export function syncIfStale() {
  const s = catalogStore.get();
  if (s.index && Date.now() - s.lastSync > SYNC_STALE_MS) void syncCatalog();
}

export async function resetCatalogCache() {
  await dbClear('kv');
  catalogStore.set({ version: null });
  await syncCatalog(true);
}
