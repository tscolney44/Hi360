import { useEffect } from 'react';
import { fullscreenElement, toggleVideoFullscreen } from './fullscreen';
import { navigate } from './router';
import { toggleFavorite } from '../state/library';
import {
  cycleRepeat, next, playerStore, prev, seekBy, adjustVolume, toggle, toggleMute, toggleShuffle,
} from '../state/player';
import { closeNowPlaying, closeSheet, openNowPlaying, toast, uiStore } from '../state/ui';

export const SHORTCUTS: [string, string][] = [
  ['Space', 'Play / pause'],
  ['← →', 'Seek 5 seconds'],
  ['↑ ↓', 'Volume'],
  ['N / P', 'Next / previous song'],
  ['M', 'Mute'],
  ['S / R', 'Shuffle / repeat'],
  ['L', 'Lyrics'],
  ['F', 'Favorite the current song'],
  ['V', 'Video full screen'],
  ['/', 'Search'],
  ['Esc', 'Close player or menu'],
];

/** Desktop keyboard shortcuts (ignored while typing in a field). */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      const isRange = tag === 'INPUT' && (t as HTMLInputElement).type === 'range';
      if ((tag === 'INPUT' && !isRange) || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
      if (isRange && e.key.startsWith('Arrow')) return;

      const ui = uiStore.get();
      if (e.key === 'Escape') {
        if (fullscreenElement()) return; // the browser is leaving full screen
        if (ui.sheet) closeSheet();
        else if (ui.npOpen) closeNowPlaying();
        return;
      }
      if (ui.sheet) return;
      if (e.key === '/') {
        e.preventDefault();
        navigate('/search');
        return;
      }
      const p = playerStore.get();
      if (!p.currentId) return;
      switch (e.key.toLowerCase()) {
        case ' ':
          if (tag === 'BUTTON' || tag === 'A') return;
          e.preventDefault();
          toggle();
          break;
        case 'arrowright':
          e.preventDefault();
          seekBy(5);
          break;
        case 'arrowleft':
          e.preventDefault();
          seekBy(-5);
          break;
        case 'arrowup':
          e.preventDefault();
          adjustVolume(0.05);
          break;
        case 'arrowdown':
          e.preventDefault();
          adjustVolume(-0.05);
          break;
        case 'n': next(); break;
        case 'p': prev(); break;
        case 'm': toggleMute(); break;
        case 's': toggleShuffle(); break;
        case 'r': cycleRepeat(); break;
        case 'l':
          if (ui.npOpen && ui.npTab === 'lyrics') closeNowPlaying();
          else openNowPlaying('lyrics');
          break;
        case 'f':
          toast(toggleFavorite(p.currentId) ? 'Added to favorites' : 'Removed from favorites');
          break;
        case 'v':
          if (p.mode === 'video') toggleVideoFullscreen();
          break;
        default:
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
