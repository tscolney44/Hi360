import { createStore } from '../lib/store';

export type Sheet =
  | null
  | { kind: 'track'; id: string }
  | { kind: 'quality' }
  | { kind: 'playlist-pick'; id: string }
  | { kind: 'new-playlist'; pendingTrackId?: string };

export const uiStore = createStore<{
  npOpen: boolean;
  npTab: 'player' | 'lyrics' | 'queue';
  sheet: Sheet;
  toast: string | null;
}>({ npOpen: false, npTab: 'player', sheet: null, toast: null });

export function openNowPlaying(tab: 'player' | 'lyrics' | 'queue' = 'player') {
  uiStore.set({ npOpen: true, npTab: tab });
}
export function closeNowPlaying() {
  uiStore.set({ npOpen: false });
}
export function openTrackMenu(id: string) {
  uiStore.set({ sheet: { kind: 'track', id } });
}
export function closeSheet() {
  uiStore.set({ sheet: null });
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(message: string) {
  uiStore.set({ toast: message });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => uiStore.set({ toast: null }), 2400);
}
