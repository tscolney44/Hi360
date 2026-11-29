import { EQ_BANDS } from '../audio/engine';
import { persistedStore, useStore } from '../lib/store';
import type { Quality, QualityPref } from '../types';

export interface Settings {
  wifiQuality: QualityPref;
  cellularQuality: QualityPref;
  downloadQuality: 'aac96' | 'aac256';
  eqEnabled: boolean;
  eqGains: number[];
  eqPreset: string;
  reduceEffects: boolean;
  prefetchLyrics: boolean;
}

export const settingsStore = persistedStore<Settings>('hi360.settings.v1', {
  wifiQuality: 'auto',
  cellularQuality: 'auto',
  downloadQuality: 'aac256',
  eqEnabled: false,
  eqGains: EQ_BANDS.map(() => 0),
  eqPreset: 'Flat',
  reduceEffects: false,
  prefetchLyrics: true,
});

export function useSettings<S>(selector: (s: Settings) => S): S {
  return useStore(settingsStore, selector);
}

export type { Quality };
