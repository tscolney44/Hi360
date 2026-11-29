import { EQ_BANDS, type AudioEngine, type AudioSource, type EngineEvent } from './engine';

type Listener = (e: EngineEvent) => void;

export class WebAudioEngine implements AudioEngine {
  readonly kind = 'web' as const;
  readonly features = { equalizer: true, bitPerfect: false, localFiles: false };

  private el: HTMLAudioElement;
  private listeners = new Set<Listener>();
  private source: AudioSource | null = null;
  private objectUrl: string | null = null;
  private retries = 0;
  private wantPlay = false;
  private pendingSeek = 0;
  private loading = false;
  private ctx: AudioContext | null = null;
  private filters: BiquadFilterNode[] = [];
  private corsOk = true;
  private eq = { enabled: false, gains: EQ_BANDS.map(() => 0) };

  constructor() {
    const el = new Audio();
    el.preload = 'auto';
    // CORS-enabled loading is needed for the equalizer (Web Audio). If a host
    // refuses it, onError() retries without it and the equalizer is disabled.
    el.crossOrigin = 'anonymous';
    this.el = el;
    el.addEventListener('timeupdate', () => this.emitTime());
    el.addEventListener('durationchange', () => this.emitTime());
    for (const ev of ['play', 'pause', 'playing', 'waiting', 'seeking', 'seeked', 'stalled']) {
      el.addEventListener(ev, () => this.emitState());
    }
    el.addEventListener('canplay', () => {
      this.loading = false;
      this.emitState();
    });
    el.addEventListener('ended', () => this.emit({ type: 'ended' }));
    el.addEventListener('error', () => this.onError());
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(e: EngineEvent) {
    this.listeners.forEach((l) => l(e));
  }
  private emitTime() {
    const d = this.el.duration;
    this.emit({ type: 'time', time: this.el.currentTime || 0, duration: isFinite(d) ? d : 0 });
  }
  private emitState() {
    const el = this.el;
    const playing = !el.paused && !el.ended;
    const buffering = this.loading || (playing && el.readyState < 3);
    this.emit({ type: 'state', playing, buffering });
  }

  load(source: AudioSource, opts: { startAt: number; autoplay: boolean }): void {
    this.source = source;
    this.retries = 0;
    this.wantPlay = opts.autoplay;
    this.pendingSeek = opts.startAt;
    this.apply();
  }

  private revoke() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  private apply() {
    const src = this.source;
    if (!src) return;
    const el = this.el;
    this.revoke();
    let url: string;
    if (src.kind === 'blob') {
      this.objectUrl = URL.createObjectURL(src.blob);
      url = this.objectUrl;
    } else {
      url = src.url;
    }
    this.loading = true;
    el.src = url;
    el.load();
    const t = this.pendingSeek;
    if (t > 0) {
      const once = () => {
        try {
          el.currentTime = t;
        } catch {
          /* seek not allowed yet */
        }
        el.removeEventListener('loadedmetadata', once);
      };
      el.addEventListener('loadedmetadata', once);
    }
    if (this.wantPlay) void this.play();
    this.emitState();
  }

  private onError() {
    const src = this.source;
    if (!src || !this.el.getAttribute('src')) return;
    if (src.kind === 'blob') {
      this.emit({ type: 'error', message: 'Downloaded file could not be played' });
      return;
    }
    this.pendingSeek = this.el.currentTime || this.pendingSeek;
    // 1st retry: reload the permanent link (it resolves to a fresh signed address)
    if (this.retries === 0) {
      this.retries = 1;
      setTimeout(() => this.apply(), 400);
      return;
    }
    // 2nd retry: host may not allow CORS media loading; play without equalizer
    if (this.retries === 1 && this.el.crossOrigin && !this.ctx) {
      this.retries = 2;
      this.corsOk = false;
      this.el.removeAttribute('crossorigin');
      setTimeout(() => this.apply(), 200);
      return;
    }
    this.loading = false;
    this.emit({ type: 'error', message: 'Playback failed' });
  }

  async play(): Promise<void> {
    this.wantPlay = true;
    try {
      if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
      await this.el.play();
    } catch (e) {
      const name = (e as { name?: string }).name;
      if (name !== 'AbortError' && name !== 'NotAllowedError') this.emit({ type: 'error', message: 'Playback failed' });
    }
    this.emitState();
  }

  pause(): void {
    this.wantPlay = false;
    this.el.pause();
  }

  seek(sec: number): void {
    if (!isFinite(sec)) return;
    try {
      this.el.currentTime = Math.max(0, sec);
    } catch {
      this.pendingSeek = sec;
    }
  }

  setVolume(v: number): void {
    this.el.volume = Math.min(1, Math.max(0, v));
  }

  getTime(): number {
    return this.el.currentTime || 0;
  }

  isLoaded(): boolean {
    return this.source !== null;
  }

  setEqualizer(enabled: boolean, gains: number[]): void {
    this.eq = { enabled, gains: EQ_BANDS.map((_, i) => gains[i] ?? 0) };
    if (enabled && !this.ctx && this.corsOk) this.buildGraph();
    this.applyGains();
  }

  private buildGraph() {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const node = ctx.createMediaElementSource(this.el);
      const filters = EQ_BANDS.map((f, i) => {
        const b = ctx.createBiquadFilter();
        b.type = i === 0 ? 'lowshelf' : i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        b.frequency.value = f;
        b.Q.value = 1.1;
        b.gain.value = 0;
        return b;
      });
      let prev: AudioNode = node;
      for (const f of filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(ctx.destination);
      this.ctx = ctx;
      this.filters = filters;
      void ctx.resume();
    } catch {
      this.ctx = null;
      this.filters = [];
    }
  }

  private applyGains() {
    this.filters.forEach((f, i) => {
      f.gain.value = this.eq.enabled ? this.eq.gains[i] : 0;
    });
  }
}
