import { persistedStore, useStore } from '../lib/store';

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
}

export interface LibraryState {
  favorites: string[];
  history: string[]; // most recent first, unique
  plays: Record<string, number>;
  listenedSec: number;
  playlists: Playlist[];
  recentSearches: string[];
}

export const libraryStore = persistedStore<LibraryState>('hi360.library.v1', {
  favorites: [],
  history: [],
  plays: {},
  listenedSec: 0,
  playlists: [],
  recentSearches: [],
});

export function useLibrary<S>(selector: (s: LibraryState) => S): S {
  return useStore(libraryStore, selector);
}

export const isFavorite = (id: string) => libraryStore.get().favorites.includes(id);

export function toggleFavorite(id: string): boolean {
  const favs = libraryStore.get().favorites;
  const on = !favs.includes(id);
  libraryStore.set({ favorites: on ? [id, ...favs] : favs.filter((x) => x !== id) });
  return on;
}

export function addHistory(id: string) {
  const h = libraryStore.get().history.filter((x) => x !== id);
  libraryStore.set({ history: [id, ...h].slice(0, 100) });
}

export function bumpPlay(id: string) {
  const plays = libraryStore.get().plays;
  libraryStore.set({ plays: { ...plays, [id]: (plays[id] ?? 0) + 1 } });
}

export function addListened(sec: number) {
  libraryStore.set({ listenedSec: libraryStore.get().listenedSec + sec });
}

const uid = () => Math.random().toString(36).slice(2, 10);

export function createPlaylist(name: string, firstTrackId?: string): Playlist {
  const p: Playlist = { id: uid(), name: name.trim() || 'New playlist', trackIds: firstTrackId ? [firstTrackId] : [], createdAt: Date.now() };
  libraryStore.set({ playlists: [...libraryStore.get().playlists, p] });
  return p;
}
export function renamePlaylist(id: string, name: string) {
  libraryStore.set({ playlists: libraryStore.get().playlists.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)) });
}
export function deletePlaylist(id: string) {
  libraryStore.set({ playlists: libraryStore.get().playlists.filter((p) => p.id !== id) });
}
export function addToPlaylist(playlistId: string, trackId: string): boolean {
  let added = false;
  libraryStore.set({
    playlists: libraryStore.get().playlists.map((p) => {
      if (p.id !== playlistId || p.trackIds.includes(trackId)) return p;
      added = true;
      return { ...p, trackIds: [...p.trackIds, trackId] };
    }),
  });
  return added;
}
export function removeFromPlaylist(playlistId: string, trackId: string) {
  libraryStore.set({
    playlists: libraryStore.get().playlists.map((p) => (p.id === playlistId ? { ...p, trackIds: p.trackIds.filter((x) => x !== trackId) } : p)),
  });
}

export function pushSearch(q: string) {
  const t = q.trim();
  if (t.length < 2) return;
  const list = libraryStore.get().recentSearches.filter((x) => x.toLowerCase() !== t.toLowerCase());
  libraryStore.set({ recentSearches: [t, ...list].slice(0, 12) });
}
export function clearSearches() {
  libraryStore.set({ recentSearches: [] });
}

export function exportLibrary(): string {
  const s = libraryStore.get();
  return JSON.stringify({ app: 'hi360', version: 1, favorites: s.favorites, playlists: s.playlists, plays: s.plays, listenedSec: s.listenedSec }, null, 2);
}

export function importLibrary(json: string): boolean {
  try {
    const d = JSON.parse(json) as Partial<LibraryState> & { app?: string };
    if (d.app !== 'hi360') return false;
    const s = libraryStore.get();
    const favs = Array.from(new Set([...(d.favorites ?? []), ...s.favorites]));
    const known = new Set(s.playlists.map((p) => p.id));
    const lists = [...s.playlists, ...(d.playlists ?? []).filter((p) => !known.has(p.id))];
    libraryStore.set({ favorites: favs, playlists: lists, plays: { ...(d.plays ?? {}), ...s.plays } });
    return true;
  } catch {
    return false;
  }
}
