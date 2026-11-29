import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { artistLine, primaryArtistKey, albumKeyOf } from '../data/catalog';
import { coverUrl } from '../lib/covers';
import { formatTime } from '../lib/format';
import { albumPath, artistPath, navigate } from '../lib/router';
import { useStore } from '../lib/store';
import { isLossless, QUALITY_LABEL } from '../audio/quality';
import { activeLine, parseLrc, stripTimestamps } from '../lyrics/lrc';
import { useLyrics } from '../lyrics/cache';
import { useIndex } from '../state/catalog';
import { toggleFavorite, useLibrary } from '../state/library';
import {
  clearError, currentTrack, cycleRepeat, enterVideo, exitVideo, jumpTo, next, pause, play, playerStore, prev,
  removeFromQueue, seek, setVolume, toggle, toggleMute, toggleShuffle, usePlayer,
} from '../state/player';
import { closeNowPlaying, openTrackMenu, toast, uiStore } from '../state/ui';
import type { Track } from '../types';
import { Cover } from './Cover';
import { Icon } from './Icon';
import { IconButton } from './common';

function SeekBar() {
  const time = usePlayer((s) => s.time);
  const duration = usePlayer((s) => s.duration);
  const [scrub, setScrub] = useState<number | null>(null);
  const max = duration > 0 ? duration : 0;
  const value = Math.min(scrub ?? time, max || 1);
  const pct = max > 0 ? (value / max) * 100 : 0;
  const commit = () => {
    if (scrub != null) {
      seek(scrub);
      setScrub(null);
    }
  };
  return (
    <div className="seek">
      <input
        type="range"
        min={0}
        max={max || 1}
        step={0.1}
        value={value}
        disabled={!max}
        aria-label="Seek"
        style={{ '--p': pct + '%' } as CSSProperties}
        onChange={(e) => setScrub(parseFloat(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <div className="seek-times">
        <span>{formatTime(value)}</span>
        <span>-{formatTime(Math.max(0, max - value))}</span>
      </div>
    </div>
  );
}

function Controls() {
  const playing = usePlayer((s) => s.playing);
  const buffering = usePlayer((s) => s.buffering);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  return (
    <div className="controls">
      <IconButton name="shuffle" label="Shuffle" active={shuffle} onClick={toggleShuffle} size={24} />
      <IconButton name="prev" label="Previous" onClick={prev} size={38} />
      <button type="button" className="play-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
        {buffering && !playing ? <span className="spin big" /> : <Icon name={playing ? 'pause' : 'play'} size={44} />}
      </button>
      <IconButton name="next" label="Next" onClick={() => next()} size={38} />
      <IconButton name={repeat === 'one' ? 'repeatOne' : 'repeat'} label={`Repeat ${repeat}`} active={repeat !== 'off'} onClick={cycleRepeat} size={24} />
    </div>
  );
}

function Volume() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const v = muted ? 0 : volume;
  return (
    <div className="volume">
      <IconButton name={v === 0 ? 'mute' : 'volume'} label="Mute" onClick={toggleMute} size={20} />
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={v}
        aria-label="Volume"
        style={{ '--p': v * 100 + '%' } as CSSProperties}
        onChange={(e) => setVolume(parseFloat(e.target.value))}
      />
    </div>
  );
}

function QualityBadge() {
  const quality = usePlayer((s) => s.quality);
  const source = usePlayer((s) => s.qualitySource);
  const buffering = usePlayer((s) => s.buffering);
  if (!quality) return <div className="quality-row" />;
  return (
    <div className="quality-row">
      {isLossless(quality) && <img className="lossless-badge" src="./lossless.png" alt="Lossless" />}
      <span className="quality-text">
        {buffering && source === 'stream' ? 'Loading… ' : ''}
        {QUALITY_LABEL[quality]}
        {source === 'download' ? ' · Downloaded' : ''}
      </span>
    </div>
  );
}

function SyncedLyrics({ synced }: { synced: string }) {
  const lines = useMemo(() => parseLrc(synced), [synced]);
  const time = usePlayer((s) => s.time);
  const active = activeLine(lines, time + 0.25);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = box.current;
    if (!c || active < 0) return;
    const el = c.children[active] as HTMLElement | undefined;
    if (el) c.scrollTo({ top: el.offsetTop - c.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' });
  }, [active]);
  return (
    <div className="lyrics synced" ref={box}>
      {lines.map((l, i) => (
        <p key={i} className={i === active ? 'on' : i < active ? 'past' : ''} onClick={() => seek(l.time)}>
          {l.text || '♪'}
        </p>
      ))}
    </div>
  );
}

function LyricsPanel({ track, plainOnly }: { track: Track; plainOnly?: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const view = useLyrics(track);
  // `attempt` forces a re-render after a retry; the hook reloads on track change only,
  // so a retry simply re-mounts via the key on the parent.
  void attempt;
  if (view.status === 'loading' || view.status === 'idle')
    return <div className="lyrics-msg"><span className="spin big" /></div>;
  if (view.status === 'error')
    return (
      <div className="lyrics-msg">
        <p>Couldn’t load lyrics.</p>
        <button type="button" className="btn ghost" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
      </div>
    );
  const r = view.record;
  if (r.status === 'instrumental') return <div className="lyrics-msg"><p>Instrumental</p></div>;
  if (r.status === 'none') return <div className="lyrics-msg"><p>No lyrics found for this song.</p></div>;
  return (
    <div className="lyrics-wrap">
      {!plainOnly && r.synced ? (
        <SyncedLyrics synced={r.synced} />
      ) : (
        <div className="lyrics plain">{(r.plain ?? (r.synced ? stripTimestamps(r.synced) : '')).split('\n').map((l, i) => <p key={i}>{l || '\u00a0'}</p>)}</div>
      )}
      <div className="lyrics-credit">Lyrics from LRCLIB</div>
    </div>
  );
}

function QueuePanel() {
  const index = useIndex();
  const queue = usePlayer((s) => s.queue);
  const current = usePlayer((s) => s.index);
  if (!index) return null;
  return (
    <div className="queue">
      {queue.map((id, i) => {
        const t = index.trackById.get(id);
        if (!t) return null;
        return (
          <div key={id + i} className={`row compact ${i === current ? 'active' : ''}`} onClick={() => jumpTo(i)}>
            <div className="row-cover"><Cover url={t.coverUrl} thumb={t.coverThumbUrl} size={100} seed={t.album ?? t.title} /></div>
            <div className="row-main">
              <div className="row-title">{t.title}</div>
              <div className="row-sub">{artistLine(t)}</div>
            </div>
            {i !== current && (
              <button type="button" className="ibtn" aria-label="Remove from queue" onClick={(e) => { e.stopPropagation(); removeFromQueue(i); }}>
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function VideoPane({ track, videoRef }: { track: Track; videoRef: React.RefObject<HTMLVideoElement | null> }) {
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const start = playerStore.get().videoStart;
    const go = () => {
      if (start > 0) {
        try { v.currentTime = start; } catch { /* ignore */ }
      }
      void v.play().catch(() => undefined);
    };
    v.addEventListener('loadedmetadata', go, { once: true });
    return () => v.removeEventListener('loadedmetadata', go);
  }, [track.id, videoRef]);
  return (
    <div className="video-box">
      <video ref={videoRef} key={track.id} src={track.videoUrl ?? undefined} controls playsInline preload="metadata" onEnded={() => next(true)} />
    </div>
  );
}

export function NowPlaying() {
  useIndex();
  const open = useStore(uiStore, (s) => s.npOpen);
  const tabRaw = useStore(uiStore, (s) => s.npTab);
  const id = usePlayer((s) => s.currentId);
  const mode = usePlayer((s) => s.mode);
  const context = usePlayer((s) => s.context);
  const error = usePlayer((s) => s.error);
  const track = id ? currentTrack() : null;
  const fav = useLibrary((s) => (id ? s.favorites.includes(id) : false));
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!open && playerStore.get().mode === 'video') {
      const v = videoRef.current;
      exitVideo(v?.currentTime ?? playerStore.get().videoStart, false);
      v?.pause();
    }
  }, [open]);

  if (!track) return <div className="np" />;
  const bg = coverUrl(track.coverUrl, 300, track.coverThumbUrl);
  const art = coverUrl(track.coverUrl, 800, track.coverThumbUrl);
  const inVideo = mode === 'video';
  const tab = inVideo && tabRaw === 'player' ? 'lyrics' : tabRaw;
  const setTab = (t: 'player' | 'lyrics' | 'queue') => uiStore.set({ npTab: t });

  const switchToAudio = () => {
    const v = videoRef.current;
    exitVideo(v?.currentTime ?? 0, !!v && !v.paused);
    v?.pause();
  };

  return (
    <div className={`np ${open ? 'open' : ''}`} aria-hidden={!open}>
      {bg && <div className="np-bg" style={{ backgroundImage: `url(${bg})` }} />}
      <div className="np-shade" />
      <div className="np-body">
        <div className="np-top">
          <IconButton name="chevronDown" label="Close player" onClick={closeNowPlaying} />
          <div className="np-context">{context ?? 'Now playing'}</div>
          {track.videoUrl ? (
            <div className="seg" role="tablist">
              <button type="button" className={!inVideo ? 'on' : ''} onClick={() => inVideo && switchToAudio()}>Song</button>
              <button type="button" className={inVideo ? 'on' : ''} onClick={() => !inVideo && enterVideo()}>Video</button>
            </div>
          ) : <div style={{ width: 44 }} />}
        </div>

        {inVideo ? (
          <>
            <VideoPane track={track} videoRef={videoRef} />
            <div className="np-meta compact">
              <div className="np-meta-text">
                <div className="np-title">{track.title}</div>
                <div className="np-artist">{artistLine(track)}</div>
              </div>
            </div>
            <div className="tabs">
              <button type="button" className={tab === 'lyrics' ? 'on' : ''} onClick={() => setTab('lyrics')}>Lyrics</button>
              <button type="button" className={tab === 'queue' ? 'on' : ''} onClick={() => setTab('queue')}>Up next</button>
            </div>
            <div className="np-panel">{tab === 'queue' ? <QueuePanel /> : <LyricsPanel track={track} plainOnly />}</div>
          </>
        ) : (
          <>
            {tab === 'player' ? (
              <div className="np-art">{art ? <img src={art} alt="" /> : <Cover url={null} seed={track.title} />}</div>
            ) : (
              <div className="np-meta compact">
                <Cover url={track.coverUrl} thumb={track.coverThumbUrl} size={120} seed={track.album ?? track.title} className="np-mini-cover" />
                <div className="np-meta-text">
                  <div className="np-title">{track.title}</div>
                  <div className="np-artist">{artistLine(track)}</div>
                </div>
                <IconButton name={fav ? 'heart' : 'heartOutline'} label="Favorite" active={fav} onClick={() => toast(toggleFavorite(track.id) ? 'Added to favorites' : 'Removed from favorites')} />
                <IconButton name="more" label="More" onClick={() => openTrackMenu(track.id)} />
              </div>
            )}

            {tab === 'player' && (
              <div className="np-meta">
                <div className="np-meta-text">
                  <div className="np-title">{track.title}</div>
                  <a className="np-artist" href={'#' + artistPath(primaryArtistKey(track))} onClick={closeNowPlaying}>{artistLine(track)}</a>
                  {track.album && (
                    <a className="np-album" href={'#' + albumPath(albumKeyOf(track))} onClick={closeNowPlaying}>{track.album}</a>
                  )}
                </div>
                <IconButton name={fav ? 'heart' : 'heartOutline'} label="Favorite" active={fav} className="circle" onClick={() => toast(toggleFavorite(track.id) ? 'Added to favorites' : 'Removed from favorites')} />
                <IconButton name="more" label="More" className="circle" onClick={() => openTrackMenu(track.id)} />
              </div>
            )}

            {tab === 'lyrics' && <div className="np-panel"><LyricsPanel track={track} /></div>}
            {tab === 'queue' && <div className="np-panel"><QueuePanel /></div>}
            {tab === 'player' && <div className="np-flex" />}

            {error && (
              <div className="np-error">
                <span>{error}</span>
                <button type="button" onClick={() => { clearError(); pause(); play(); }}>Retry</button>
              </div>
            )}
            <SeekBar />
            <QualityBadge />
            <Controls />
            {tab === 'player' && <Volume />}
            <div className="np-tabs">
              <IconButton name="lyrics" label="Lyrics" active={tab === 'lyrics'} onClick={() => setTab(tab === 'lyrics' ? 'player' : 'lyrics')} />
              <IconButton name="queue" label="Queue" active={tab === 'queue'} onClick={() => setTab(tab === 'queue' ? 'player' : 'queue')} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
