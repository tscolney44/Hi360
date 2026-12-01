import { useSyncExternalStore } from 'react';

function currentPath(): string {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/' + h;
}
function subscribe(fn: () => void) {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}

export function useRoute(): string {
  return useSyncExternalStore(subscribe, currentPath, () => '/');
}
export function navigate(path: string) {
  location.hash = '#' + path;
}
export function goBack() {
  if (history.length > 1) history.back();
  else navigate('/');
}
export const enc = (s: string) => encodeURIComponent(s);
export function segments(path: string): string[] {
  return path
    .split('?')[0]
    .split('/')
    .filter(Boolean)
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
}
export const albumPath = (key: string) => `/album/${enc(key)}`;
export const artistPath = (key: string) => `/artist/${enc(key)}`;
export const artistSectionPath = (key: string, section: string) => `/artist/${enc(key)}/${section}`;
export const genrePath = (key: string) => `/genre/${enc(key)}`;
export const playlistPath = (id: string) => `/playlist/${enc(id)}`;
