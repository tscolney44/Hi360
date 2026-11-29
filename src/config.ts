const env = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}) as Record<
  string,
  string | undefined
>;

export const APP_NAME = 'Hi360';
export const APP_VERSION = '0.1.0';

// Read-only Hi360 catalog API (Apps Script). Override with VITE_API_URL.
export const API_URL =
  env.VITE_API_URL ||
  'https://script.google.com/macros/s/AKfycbz_K8b-9Q65pqiOpP_eqPpphnr2shXwGyhAVOq73t6LxqM6gTl2q8Wp1UEo6NuILGME/exec';

// Lyrics provider (LRCLIB). Point VITE_LYRICS_BASE at your own proxy later if needed.
export const LYRICS_BASE = (env.VITE_LYRICS_BASE || 'https://lrclib.net').replace(/\/$/, '');

export const SYNC_STALE_MS = 10 * 60 * 1000;
export const LYRICS_MISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
