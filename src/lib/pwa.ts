import { createStore, useStore } from './store';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const isStandalone = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true);

export const pwaStore = createStore({ canInstall: false, installed: isStandalone() });
export const usePwa = <S,>(sel: (s: { canInstall: boolean; installed: boolean }) => S): S => useStore(pwaStore, sel);

let deferred: InstallEvent | null = null;

export async function promptInstall(): Promise<void> {
  if (!deferred) return;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  if (outcome === 'accepted') pwaStore.set({ canInstall: false });
  deferred = null;
}

/** Registers the service worker (production only) and listens for the install prompt. */
export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    pwaStore.set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    pwaStore.set({ canInstall: false, installed: true });
  });
  const prod = (import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD;
  if (prod && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    });
  }
}
