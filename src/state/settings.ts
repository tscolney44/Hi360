import { EQ_BANDS } from '../audio/engine';
import { persistedStore, useStore } from '../lib/store';
import type { Quality, QualityPref } from '../types';

export interface Settings {
  wifiQuality: QualityPref;
  cellularQuality: QualityPref;
  eqEnabled: boolean;
  eqGains: number[];
  eqPreset: string;
  reduceEffects: boolean;
  prefetchLyrics: boolean;
  prefetchVideo: boolean;
}

export const settingsStore = persistedStore<Settings>('hi360.settings.v1', {
  wifiQuality: 'auto',
  cellularQuality: 'auto',
  eqEnabled: false,
  eqGains: EQ_BANDS.map(() => 0),
  eqPreset: 'Flat',
  reduceEffects: false,
  prefetchLyrics: true,
  prefetchVideo: true,
});

export function useSettings<S>(selector: (s: Settings) => S): S {
  return useStore(settingsStore, selector);
}

export type { Quality };
