import type { AudioEngine } from './engine';
import { WebAudioEngine } from './webEngine';

// Phase 2: return the native Android engine here when running inside Capacitor.
export const engine: AudioEngine = new WebAudioEngine();
