import { useSyncExternalStore } from 'react';

const WIDE = '(min-width: 900px)';

function subscribe(fn: () => void) {
  const mql = window.matchMedia(WIDE);
  mql.addEventListener('change', fn);
  return () => mql.removeEventListener('change', fn);
}

/** True on desktop-sized windows (and landscape tablets): sidebar + player bar layout. */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
