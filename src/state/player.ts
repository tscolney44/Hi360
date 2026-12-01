import { engine } from '../audio';
import type { AudioSource } from '../audio/engine';
import { canPlayQuality, getNet, pickQuality, QUALITY_LABEL } from '../audio/quality';
import { artistLine } from '../data/catalog';
import { coverUrl } from '../lib/covers';
import { createStore, useStore } from '../lib/store';
import { loadLyrics, prefetchLyrics } from '../lyrics/cache';
import { isDesktop } from '../lib/fullscreen';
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
  videoAspect: number;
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
  videoAspect: 16 / 9,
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
    scheduleWarm(track);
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
  if (!s.playing) return;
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
      if (s.mode === 'audio') onEngineError(e.message);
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

export function playList(ids: string[], start = 0, opts: { shuffle?: boolean; label?: string; video?: boolean } = {}) {
  const idx = getIndex();
  if (!idx) return;
  const startId = ids[start];
  const list = ids.filter((id) => idx.trackById.has(id));
  if (!list.length) return;
  const wasVideo = P.get().mode === 'video';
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
    mode: (wasVideo || opts.video) && track?.videoUrl ? 'video' : 'audio',
  });
  if (P.get().mode === 'video') {
    if (!wasVideo) {
      engine.pause();
      flushListened();
    }
    startVideo(track!, 0, true);
  } else {
    if (wasVideo) stopVideo();
    loadCurrent(true);
  }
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
  const wasVideo = s.mode === 'video';
  const keepVideo = wasVideo && !!t?.videoUrl;
  P.set({ index: i, currentId: id, mode: keepVideo ? 'video' : 'audio' });
  if (keepVideo) {
    startVideo(t!, 0, autoplay);
  } else {
    if (wasVideo) stopVideo();
    loadCurrent(autoplay);
  }
}

export function next(auto = false) {
  const s = P.get();
  if (!s.queue.length) return;
  if (s.index < s.queue.length - 1) return goTo(s.index + 1);
  if (s.repeat === 'all') return goTo(0);
  if (auto) {
    pause();
    seek(0);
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
  if (P.get().mode === 'video') {
    try {
      videoEl.currentTime = sec;
    } catch {
      videoSeekTo = sec;
    }
    lastTick = sec;
    P.set({ time: sec });
    updateMediaPosition();
    return;
  }
  engine.seek(sec);
  lastTick = sec;
  P.set({ time: sec });
  updateMediaPosition();
}

export function play() {
  const s = P.get();
  if (!s.currentId) return;
  if (s.mode === 'video') {
    videoWanted = true;
    P.set({ buffering: videoEl.readyState < 3 });
    void videoEl.play().catch(() => syncVideoState());
    return;
  }
  if (loadedId !== s.currentId || !engine.isLoaded()) loadCurrent(true, s.time);
  else void engine.play();
}

export function pause() {
  if (P.get().mode === 'video') {
    videoWanted = false;
    videoEl.pause();
    return;
  }
  engine.pause();
}

export function toggle() {
  P.get().playing ? pause() : play();
}

function applyVolume() {
  const v = P.get().muted ? 0 : P.get().volume;
  engine.setVolume(v);
  videoEl.volume = v;
}

export function setVolume(v: number) {
  P.set({ volume: v, muted: false });
  applyVolume();
}

export function toggleMute() {
  P.set({ muted: !P.get().muted });
  applyVolume();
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
// One <video> element lives for the whole session. VideoStage puts it on screen; the player
// store drives it exactly like the audio engine, so the same buttons control both.

export const videoEl: HTMLVideoElement = document.createElement('video');
videoEl.playsInline = true;
videoEl.preload = 'auto';
videoEl.setAttribute('playsinline', '');
videoEl.setAttribute('webkit-playsinline', '');

let videoFor: string | null = null; // track whose video is loaded in videoEl
let videoSeekTo = 0;
let videoWanted = false;
let warmNextUrl: string | null = null;
let warmTimer: ReturnType<typeof setTimeout> | undefined;
let warmNextTimer: ReturnType<typeof setTimeout> | undefined;

// Second, hidden element: starts fetching the next song's video so skipping stays quick.
const warmEl = document.createElement('video');
warmEl.preload = 'auto';
warmEl.muted = true;

const lowData = () => {
  const n = getNet();
  return n.saveData || n.cellular || !settingsStore.get().prefetchVideo;
};

function videoState() {
  const v = videoEl;
  const playing = !v.paused && !v.ended;
  return { playing, buffering: v.seeking || ((playing || videoWanted) && v.readyState < 3) };
}

function syncVideoState() {
  if (P.get().mode !== 'video') return;
  const st = videoState();
  P.set(st);
  updateMediaState();
  if (!st.playing) flushListened();
}

function syncVideoTime() {
  if (P.get().mode !== 'video') return;
  const d = videoEl.duration;
  P.set({ time: videoEl.currentTime, duration: isFinite(d) && d > 0 ? d : currentTrack()?.durationSec ?? 0 });
  tick(videoEl.currentTime);
}

videoEl.addEventListener('timeupdate', syncVideoTime);
videoEl.addEventListener('durationchange', syncVideoTime);
for (const ev of ['play', 'pause', 'playing', 'waiting', 'seeking', 'seeked', 'stalled', 'canplay', 'loadstart']) {
  videoEl.addEventListener(ev, syncVideoState);
}
videoEl.addEventListener('loadedmetadata', () => {
  if (videoSeekTo > 0) {
    try {
      videoEl.currentTime = videoSeekTo;
    } catch {
      /* not seekable yet */
    }
  }
  videoSeekTo = 0;
  if (videoEl.videoWidth && videoEl.videoHeight) P.set({ videoAspect: videoEl.videoWidth / videoEl.videoHeight });
});
videoEl.addEventListener('ended', () => {
  if (P.get().mode === 'video') next(true);
});
videoEl.addEventListener('error', () => {
  if (P.get().mode !== 'video' || !videoEl.getAttribute('src')) return;
  toast('Video unavailable, playing the song instead');
  exitVideo();
});

function setVideoSource(track: Track, startAt: number) {
  if (!track.videoUrl) return;
  if (videoFor !== track.id || videoEl.error) {
    videoFor = track.id;
    videoSeekTo = startAt;
    P.set({ videoAspect: 16 / 9 });
    videoEl.poster = coverUrl(track.coverUrl, 800, track.coverThumbUrl) ?? '';
    videoEl.src = track.videoUrl;
    videoEl.load();
  } else if (videoEl.readyState >= 1) {
    try {
      videoEl.currentTime = startAt;
    } catch {
      videoSeekTo = startAt;
    }
  } else {
    videoSeekTo = startAt;
  }
}

function startVideo(track: Track, startAt: number, autoplay: boolean) {
  setVideoSource(track, startAt);
  lastTick = startAt;
  videoWanted = autoplay;
  videoEl.volume = P.get().muted ? 0 : P.get().volume;
  P.set({ time: startAt, duration: track.durationSec ?? 0, playing: false, buffering: autoplay, error: null });
  if (autoplay) void videoEl.play().catch(() => syncVideoState());
  syncMediaSession(track);
  scheduleWarmNext();
}

function stopVideo() {
  videoWanted = false;
  videoEl.pause();
}

/** Called by VideoStage after it re-attaches the element (a paused element must not stay paused by accident). */
export function ensureVideoPlaying() {
  if (P.get().mode === 'video' && videoWanted && videoEl.paused) void videoEl.play().catch(() => undefined);
}

/** Starts loading the current song's video in the background (Wi-Fi only) so switching to it is quick. */
export function warmVideo(track: Track | null | undefined) {
  if (!track?.videoUrl || lowData() || P.get().mode === 'video') return;
  if (videoFor === track.id && !videoEl.error) return;
  videoFor = track.id;
  videoSeekTo = 0;
  P.set({ videoAspect: 16 / 9 });
  videoEl.poster = coverUrl(track.coverUrl, 800, track.coverThumbUrl) ?? '';
  videoEl.src = track.videoUrl;
  videoEl.load();
}

function scheduleWarm(track: Track) {
  clearTimeout(warmTimer);
  if (!track.videoUrl) return;
  warmTimer = setTimeout(() => {
    if (P.get().currentId === track.id) warmVideo(track);
  }, 1500);
}

function scheduleWarmNext() {
  clearTimeout(warmNextTimer);
  if (lowData()) return;
  warmNextTimer = setTimeout(() => {
    const n = upcoming(1)[0];
    if (n?.videoUrl && n.videoUrl !== warmNextUrl) {
      warmNextUrl = n.videoUrl;
      warmEl.src = n.videoUrl;
      warmEl.load();
    }
  }, 4000);
}

/** Switches to the music video at the same position, keeping play / pause as it is. */
export function enterVideo() {
  const t = currentTrack();
  const s = P.get();
  if (!t?.videoUrl || s.mode === 'video') return;
  const at = loadedId === t.id && engine.isLoaded() ? engine.getTime() : s.time;
  const wasPlaying = s.playing;
  engine.pause();
  flushListened();
  P.set({ mode: 'video' });
  startVideo(t, at, wasPlaying);
}

/** Goes back to the audio stream at the video's current position. */
export function exitVideo() {
  if (P.get().mode !== 'video') return;
  const time = videoEl.currentTime || P.get().time;
  const wasPlaying = videoWanted || (!videoEl.paused && !videoEl.ended);
  stopVideo();
  flushListened();
  P.set({ mode: 'audio', time, playing: false, buffering: wasPlaying });
  lastTick = time;
  if (loadedId === P.get().currentId && engine.isLoaded()) {
    engine.seek(time);
    if (wasPlaying) void engine.play();
  } else {
    loadCurrent(wasPlaying, time, [], true);
  }
}

// Phones stop video in the background. Hand over to the audio (same position) when the page is
// hidden and come back to the video when it is visible again, so the music never stops.
let autoAudio = false;
document.addEventListener('visibilitychange', () => {
  if (isDesktop()) return;
  if (document.hidden) {
    if (P.get().mode === 'video' && videoWanted) {
      autoAudio = true;
      exitVideo();
    }
  } else if (autoAudio) {
    autoAudio = false;
    if (P.get().mode === 'audio') enterVideo();
  }
});

/** The 3-dot menu action: song <-> video. */
export function convertCurrent() {
  if (P.get().mode === 'audio') enterVideo();
  else exitVideo();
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
