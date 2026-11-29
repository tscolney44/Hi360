import { engine } from '../audio';
import type { AudioSource } from '../audio/engine';
import { canPlayQuality, getNet, pickQuality, QUALITY_LABEL } from '../audio/quality';
import { artistLine } from '../data/catalog';
import { coverUrl } from '../lib/covers';
import { createStore, useStore } from '../lib/store';
import { loadLyrics, prefetchLyrics } from '../lyrics/cache';
import type { Quality, QualityPref, Track } from '../types';
import { catalogStore } from './catalog';
import { addHistory, addListened, bumpPlay } from './library';
import { settingsStore } from './settings';
import { toast } from './ui';

export interface PlayerState {
  queue: string[];
  index: number;
  currentId: string | null;
  playing: boolean;
  buffering: boolean;
  time: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  quality: Quality | null;
  qualitySource: 'stream' | null;
  manualQuality: Quality | null;
  mode: 'audio' | 'video';
  videoStart: number;
  error: string | null;
  context: string | null;
}

export const playerStore = createStore<PlayerState>({
  queue: [],
  index: 0,
  currentId: null,
  playing: false,
  buffering: false,
  time: 0,
  duration: 0,
  volume: 1,
  muted: false,
  shuffle: false,
  repeat: 'off',
  quality: null,
  qualitySource: null,
  manualQuality: null,
  mode: 'audio',
  videoStart: 0,
  error: null,
  context: null,
});
const P = playerStore;
export const usePlayer = <S,>(sel: (s: PlayerState) => S): S => useStore(playerStore, sel);

const SESSION_KEY = 'hi360.session.v1';
let manual: { id: string; quality: Quality } | null = null;
let loadedId: string | null = null;
let currentQuality: Quality | null = null;
let tried: Quality[] = [];
let origQueue: string[] | null = null;
let lastTick = 0;
let accum = 0;
let trackListened = 0;
let counted = false;
let lastSessionSave = 0;
let lastMediaSecond = -1;

const getIndex = () => catalogStore.get().index;

export function currentTrack(): Track | null {
  const id = P.get().currentId;
  return id ? getIndex()?.trackById.get(id) ?? null : null;
}

function shuffled<T>(list: T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------- loading

function loadCurrent(autoplay: boolean, startAt = 0, exclude: Quality[] = [], quiet = false) {
  const idx = getIndex();
  const id = P.get().currentId;
  if (!idx || !id) return;
  const track = idx.trackById.get(id);
  if (!track) return;
  tried = exclude.slice();
  if (manual && manual.id !== id) {
    manual = null;
    P.set({ manualQuality: null });
  }

  const net = getNet();
  const st = settingsStore.get();
  const pref: QualityPref = manual ? manual.quality : net.cellular ? st.cellularQuality : st.wifiQuality;
  const choice = pickQuality(track, pref, net, canPlayQuality, exclude) ?? pickQuality(track, pref, net, () => true, exclude);
  if (!choice) {
    P.set({ error: 'No playable file for this track', playing: false, buffering: false });
    return;
  }

  currentQuality = choice.quality;
  loadedId = id;
  if (!quiet) {
    counted = false;
    accum = 0;
    trackListened = 0;
  }
  lastTick = startAt;
  P.set({ quality: choice.quality, qualitySource: 'stream', error: null, time: startAt, duration: track.durationSec ?? 0, buffering: autoplay });
  engine.setVolume(P.get().muted ? 0 : P.get().volume);
  engine.load({ kind: 'url', url: choice.url }, { startAt, autoplay });
  syncMediaSession(track);
  if (exclude.length === 0 && !quiet) {
    addHistory(id);
    if (settingsStore.get().prefetchLyrics) {
      prefetchLyrics([track, ...upcoming(2)]);
    }
  }
}

function upcoming(n: number): Track[] {
  const idx = getIndex();
  if (!idx) return [];
  const { queue, index, repeat } = P.get();
  const out: Track[] = [];
  for (let i = 1; i <= n; i++) {
    let j = index + i;
    if (j >= queue.length) {
      if (repeat !== 'all') break;
      j %= queue.length;
    }
    const t = idx.trackById.get(queue[j]);
    if (t) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------- engine events

function flushListened() {
  if (accum > 0) {
    addListened(accum);
    accum = 0;
  }
}

function tick(time: number) {
  const s = P.get();
  const d = time - lastTick;
  lastTick = time;
  if (!s.playing || s.mode !== 'audio') return;
  if (d > 0 && d <= 1.5) {
    accum += d;
    trackListened += d;
    if (accum >= 5) flushListened();
    if (!counted && s.currentId && trackListened >= Math.min(30, (s.duration || 60) * 0.5)) {
      counted = true;
      bumpPlay(s.currentId);
    }
  }
  const now = Date.now();
  if (now - lastSessionSave > 3000) {
    lastSessionSave = now;
    saveSession();
  }
  const sec = Math.floor(time);
  if (sec !== lastMediaSecond) {
    lastMediaSecond = sec;
    updateMediaPosition();
  }
}

engine.subscribe((e) => {
  const s = P.get();
  switch (e.type) {
    case 'time': {
      if (s.mode === 'audio') {
        const dur = e.duration || currentTrack()?.durationSec || 0;
        P.set({ time: e.time, duration: dur });
        tick(e.time);
      }
      break;
    }
    case 'state':
      if (s.mode === 'audio') {
        P.set({ playing: e.playing, buffering: e.buffering });
        if (!e.playing) flushListened();
        updateMediaState();
      }
      break;
    case 'ended':
      if (s.mode === 'audio') onEnded();
      break;
    case 'error':
      onEngineError(e.message);
      break;
  }
});

function onEnded() {
  if (P.get().repeat === 'one') {
    counted = false;
    trackListened = 0;
    engine.seek(0);
    void engine.play();
    return;
  }
  next(true);
}

function onEngineError(message: string) {
  const s = P.get();
  const track = currentTrack();
  if (!track) {
    P.set({ error: message, playing: false, buffering: false });
    return;
  }
  const exclude = [...tried, currentQuality].filter((q): q is Quality => !!q);
  const net = getNet();
  const alt = pickQuality(track, 'auto', net, () => true, exclude);
  if (alt) {
    toast(`Switching to ${QUALITY_LABEL[alt.quality]}`);
    loadCurrent(true, engine.getTime(), exclude);
  } else {
    P.set({ error: message, playing: false, buffering: false });
  }
}

// ---------------------------------------------------------------- actions

export function playList(ids: string[], start = 0, opts: { shuffle?: boolean; label?: string } = {}) {
  const idx = getIndex();
  if (!idx) return;
  const startId = ids[start];
  const list = ids.filter((id) => idx.trackById.has(id));
  if (!list.length) return;
  const wantShuffle = opts.shuffle ?? P.get().shuffle;
  let queue = list;
  let at = Math.max(0, list.indexOf(startId));
  origQueue = null;
  if (wantShuffle) {
    origQueue = list;
    const first = opts.shuffle ? list[Math.floor(Math.random() * list.length)] : list[at];
    queue = [first, ...shuffled(list.filter((x) => x !== first))];
    at = 0;
  }
  const track = idx.trackById.get(queue[at]);
  P.set({
    queue,
    index: at,
    currentId: queue[at],
    shuffle: wantShuffle,
    context: opts.label ?? null,
    mode: P.get().mode === 'video' && track?.videoUrl ? 'video' : 'audio',
  });
  if (P.get().mode === 'video') P.set({ videoStart: 0, playing: false });
  else loadCurrent(true);
}

export function playOne(id: string, label?: string) {
  playList([id], 0, { label, shuffle: false });
}

function goTo(i: number, autoplay = true) {
  const s = P.get();
  const idx = getIndex();
  if (!idx || i < 0 || i >= s.queue.length) return;
  const id = s.queue[i];
  const t = idx.trackById.get(id);
  const keepVideo = s.mode === 'video' && !!t?.videoUrl;
  P.set({ index: i, currentId: id, mode: keepVideo ? 'video' : 'audio', videoStart: 0 });
  if (!keepVideo) loadCurrent(autoplay);
  else syncMediaSession(t!);
}

export function next(auto = false) {
  const s = P.get();
  if (!s.queue.length) return;
  if (s.index < s.queue.length - 1) return goTo(s.index + 1);
  if (s.repeat === 'all') return goTo(0);
  if (auto) {
    engine.pause();
    engine.seek(0);
    P.set({ playing: false, time: 0 });
  }
}

export function prev() {
  const s = P.get();
  if (s.time > 3 || s.index === 0) {
    seek(0);
    return;
  }
  goTo(s.index - 1);
}

export function jumpTo(i: number) {
  goTo(i);
}

export function seek(sec: number) {
  if (P.get().mode !== 'audio') return;
  engine.seek(sec);
  lastTick = sec;
  P.set({ time: sec });
  updateMediaPosition();
}

export function play() {
  const s = P.get();
  if (!s.currentId || s.mode !== 'audio') return;
  if (loadedId !== s.currentId || !engine.isLoaded()) loadCurrent(true, s.time);
  else void engine.play();
}

export function pause() {
  engine.pause();
}

export function toggle() {
  P.get().playing ? pause() : play();
}

export function setVolume(v: number) {
  P.set({ volume: v, muted: false });
  engine.setVolume(v);
}

export function toggleMute() {
  const m = !P.get().muted;
  P.set({ muted: m });
  engine.setVolume(m ? 0 : P.get().volume);
}

export function toggleShuffle() {
  const s = P.get();
  if (!s.shuffle) {
    origQueue = s.queue.slice();
    const cur = s.currentId;
    const rest = shuffled(s.queue.filter((_, i) => i !== s.index));
    P.set({ shuffle: true, queue: cur ? [cur, ...rest] : rest, index: 0 });
  } else {
    const cur = s.currentId;
    const q = origQueue ?? s.queue;
    P.set({ shuffle: false, queue: q, index: Math.max(0, cur ? q.indexOf(cur) : 0) });
    origQueue = null;
  }
}

export function cycleRepeat() {
  const r = P.get().repeat;
  P.set({ repeat: r === 'off' ? 'all' : r === 'all' ? 'one' : 'off' });
}

export function addToQueue(id: string) {
  const s = P.get();
  if (!s.queue.length) return playOne(id);
  P.set({ queue: [...s.queue, id] });
  if (origQueue) origQueue = [...origQueue, id];
  toast('Added to queue');
}

export function playNext(id: string) {
  const s = P.get();
  if (!s.queue.length) return playOne(id);
  const q = s.queue.slice();
  q.splice(s.index + 1, 0, id);
  P.set({ queue: q });
  toast('Playing next');
}

export function removeFromQueue(i: number) {
  const s = P.get();
  if (i === s.index || i < 0 || i >= s.queue.length) return;
  const q = s.queue.filter((_, k) => k !== i);
  P.set({ queue: q, index: i < s.index ? s.index - 1 : s.index });
}

export function clearError() {
  P.set({ error: null });
}

export function seekBy(delta: number) {
  const s = P.get();
  const max = s.duration > 0 ? s.duration : Number.MAX_SAFE_INTEGER;
  seek(Math.max(0, Math.min(max, s.time + delta)));
}

export function adjustVolume(delta: number) {
  setVolume(Math.max(0, Math.min(1, (P.get().muted ? 0 : P.get().volume) + delta)));
}

/** Manually picks the quality of the song that is playing now ('auto' goes back to the Settings choice). */
export function setCurrentQuality(pref: QualityPref) {
  const s = P.get();
  const track = currentTrack();
  if (!track || s.mode !== 'audio') return;
  if (pref === 'auto') {
    manual = null;
  } else {
    if (!track[pref]) return;
    manual = { id: track.id, quality: pref };
  }
  P.set({ manualQuality: manual ? manual.quality : null });
  const at = loadedId === track.id && engine.isLoaded() ? engine.getTime() : s.time;
  loadCurrent(s.playing, at, [], true);
  toast(pref === 'auto' ? 'Quality: Auto' : `Switching to ${QUALITY_LABEL[pref]}`);
}

// ---------------------------------------------------------------- video mode

export function enterVideo() {
  const t = currentTrack();
  if (!t?.videoUrl) return;
  const time = P.get().time;
  engine.pause();
  P.set({ mode: 'video', videoStart: time, playing: false, buffering: false });
}

/** Switches the current song between audio and its music video (the 3-dot menu action). */
export function convertCurrent() {
  const s = P.get();
  const t = currentTrack();
  if (!t) return;
  if (s.mode === 'audio') {
    if (t.videoUrl) enterVideo();
    return;
  }
  const v = document.querySelector<HTMLVideoElement>('.video-box video');
  exitVideo(v?.currentTime ?? s.videoStart, !!v && !v.paused);
  v?.pause();
}

export function exitVideo(time: number, resume: boolean) {
  P.set({ mode: 'audio', time });
  if (loadedId === P.get().currentId && engine.isLoaded()) {
    engine.seek(time);
    lastTick = time;
    if (resume) void engine.play();
  } else {
    loadCurrent(resume, time);
  }
}

// ---------------------------------------------------------------- session

function saveSession() {
  const s = P.get();
  try {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ queue: s.queue, index: s.index, time: s.time, shuffle: s.shuffle, repeat: s.repeat, volume: s.volume }),
    );
  } catch {
    /* ignore */
  }
}

export function restoreSession() {
  const idx = getIndex();
  if (!idx || P.get().currentId) return;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const d = JSON.parse(raw) as Partial<PlayerState>;
    const queue = (d.queue ?? []).filter((id) => idx.trackById.has(id));
    if (!queue.length) return;
    const at = Math.min(Math.max(0, d.index ?? 0), queue.length - 1);
    P.set({
      queue,
      index: at,
      currentId: queue[at],
      time: d.time ?? 0,
      duration: idx.trackById.get(queue[at])?.durationSec ?? 0,
      shuffle: !!d.shuffle,
      repeat: d.repeat ?? 'off',
      volume: typeof d.volume === 'number' ? d.volume : 1,
    });
    engine.setVolume(P.get().volume);
    syncMediaSession(idx.trackById.get(queue[at])!);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- media session (lock screen / media keys)

function syncMediaSession(track: Track) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const art = coverUrl(track.coverUrl, 512, track.coverThumbUrl);
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: artistLine(track),
    album: track.album ?? '',
    artwork: art ? [{ src: art, sizes: '512x512' }] : [],
  });
  const h = (a: MediaSessionAction, fn: MediaSessionActionHandler) => {
    try {
      navigator.mediaSession.setActionHandler(a, fn);
    } catch {
      /* unsupported action */
    }
  };
  h('play', () => play());
  h('pause', () => pause());
  h('previoustrack', () => prev());
  h('nexttrack', () => next());
  h('seekto', (d) => d.seekTime != null && seek(d.seekTime));
}

function updateMediaState() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.playbackState = P.get().playing ? 'playing' : 'paused';
}

function updateMediaPosition() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const { duration, time } = P.get();
  if (!duration || !isFinite(duration)) return;
  try {
    navigator.mediaSession.setPositionState({ duration, position: Math.min(time, duration), playbackRate: 1 });
  } catch {
    /* ignore */
  }
}

// keep the engine's equalizer in sync with settings
function applyEq() {
  const s = settingsStore.get();
  engine.setEqualizer(s.eqEnabled, s.eqGains);
}
settingsStore.subscribe(applyEq);
applyEq();

export function warmLyricsFor(track: Track) {
  void loadLyrics(track, 'high');
}
