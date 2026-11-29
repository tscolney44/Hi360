export type AudioSource = { kind: 'url'; url: string } | { kind: 'blob'; blob: Blob };

export type EngineEvent =
  | { type: 'time'; time: number; duration: number }
  | { type: 'state'; playing: boolean; buffering: boolean }
  | { type: 'ended' }
  | { type: 'error'; message: string };

/**
 * Everything the app needs from a player. The web build implements this with an
 * HTML audio element. Phase 2 adds a native Android implementation (bit-perfect,
 * USB DAC, background playback) behind the same interface.
 */
export interface AudioEngine {
  readonly kind: 'web' | 'native';
  readonly features: { equalizer: boolean; bitPerfect: boolean; localFiles: boolean };
  load(source: AudioSource, opts: { startAt: number; autoplay: boolean }): void;
  play(): Promise<void>;
  pause(): void;
  seek(sec: number): void;
  setVolume(v: number): void;
  setEqualizer(enabled: boolean, gains: number[]): void;
  getTime(): number;
  isLoaded(): boolean;
  subscribe(fn: (e: EngineEvent) => void): () => void;
}

export const EQ_BANDS = [60, 150, 400, 1000, 2400, 6000, 15000];
export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0],
  'Bass boost': [6, 5, 3, 1, 0, 0, 0],
  'Treble boost': [0, 0, 0, 0, 2, 4, 6],
  Vocal: [-2, -1, 1, 4, 4, 2, 0],
  Acoustic: [3, 3, 2, 1, 2, 3, 2],
  Rock: [4, 3, -1, -2, 1, 3, 4],
  'Late night': [3, 2, 0, -1, 0, 1, 2],
};
