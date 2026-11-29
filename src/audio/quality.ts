import type { Quality, QualityPref, Track } from '../types';

export const QUALITY_ORDER: Quality[] = ['aac96', 'aac256', 'flac16', 'flac24'];

export const QUALITY_LABEL: Record<Quality, string> = {
  aac96: 'Low · 96 kbps',
  aac256: 'High · AAC 256 kbps',
  flac16: 'Lossless · FLAC 16-bit',
  flac24: 'Hi-Res · FLAC 24-bit',
};
export const QUALITY_SHORT: Record<Quality, string> = {
  aac96: '96 kbps',
  aac256: 'AAC 256',
  flac16: 'FLAC 16-bit',
  flac24: 'FLAC 24-bit',
};
export const QUALITY_DETAIL: Record<Quality, { title: string; sub: string }> = {
  aac96: { title: 'Low', sub: 'AAC 96 kbps · saves data' },
  aac256: { title: 'High', sub: 'AAC 256 kbps' },
  flac16: { title: 'Lossless', sub: 'FLAC 16-bit / 44.1 kHz (CD quality)' },
  flac24: { title: 'Hi-Res Lossless', sub: 'FLAC 24-bit, up to 192 kHz' },
};
export const isLossless = (q: Quality | null): boolean => q === 'flac16' || q === 'flac24';

export interface NetInfo {
  cellular: boolean;
  saveData: boolean;
}

export function getNet(): NetInfo {
  const c = (typeof navigator !== 'undefined' ? (navigator as unknown as { connection?: { type?: string; saveData?: boolean } }).connection : undefined) ?? {};
  return { cellular: c.type === 'cellular', saveData: !!c.saveData };
}

let probe: HTMLAudioElement | null = null;
export function canPlayQuality(q: Quality): boolean {
  if (typeof document === 'undefined') return true;
  probe ??= document.createElement('audio');
  const p = probe;
  const ok = (t: string) => p.canPlayType(t) !== '';
  switch (q) {
    case 'aac96': // served as an Ogg file by the current host; AAC in MP4 also accepted
      return ok('audio/ogg') || ok('audio/mp4; codecs="mp4a.40.2"');
    case 'aac256':
      return ok('audio/mp4; codecs="mp4a.40.2"') || ok('audio/x-m4a') || ok('audio/aac');
    default:
      return ok('audio/flac') || ok('audio/x-flac');
  }
}

export interface Choice {
  quality: Quality;
  url: string;
}

/** Picks the preferred quality, then walks down, then up, skipping missing/unplayable/excluded files. */
export function pickQuality(
  track: Track,
  pref: QualityPref,
  net: NetInfo,
  canPlay: (q: Quality) => boolean,
  exclude: Quality[] = [],
): Choice | null {
  const target: Quality = pref === 'auto' ? (net.saveData ? 'aac96' : net.cellular ? 'aac256' : 'flac16') : pref;
  const start = QUALITY_ORDER.indexOf(target);
  const sequence = [...QUALITY_ORDER.slice(0, start + 1).reverse(), ...QUALITY_ORDER.slice(start + 1)];
  for (const q of sequence) {
    const url = track[q];
    if (url && !exclude.includes(q) && canPlay(q)) return { quality: q, url };
  }
  return null;
}
