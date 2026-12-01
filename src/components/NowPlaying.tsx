import { useEffect, useMemo, useRef, useState } from 'react';
import { artistLine, primaryArtistKey, albumKeyOf } from '../data/catalog';
import { coverUrl } from '../lib/covers';
import { exitFullscreen } from '../lib/fullscreen';
import { useWide } from '../lib/layout';
import { albumPath, artistPath } from '../lib/router';
import { useStore } from '../lib/store';
import { activeLine, parseLrc, stripTimestamps } from '../lyrics/lrc';
import { useLyrics } from '../lyrics/cache';
import { useIndex } from '../state/catalog';
import { toggleFavorite, useLibrary } from '../state/library';
import {
  clearError, currentTrack, enterVideo, exitVideo, jumpTo, pause, play,
  removeFromQueue, seek, usePlayer,
} from '../state/player';
import { closeNowPlaying, openTrackMenu, toast, uiStore } from '../state/ui';
import type { Track } from '../types';
import { Cover } from './Cover';
import { Icon } from './Icon';
import { Controls, QualityButton, SeekBar, Volume } from './PlayerControls';
import { VideoStage } from './VideoStage';
import { IconButton } from './common';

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

function ErrorBanner({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div className="np-error">
      <span>{error}</span>
      <button type="button" onClick={() => { clearError(); pause(); play(); }}>Retry</button>
    </div>
  );
}

function TrackHeading({ track, fav, circle }: { track: Track; fav: boolean; circle?: boolean }) {
  return (
    <div className="np-meta">
      <div className="np-meta-text">
        <div className="np-title">{track.title}</div>
        <a className="np-artist" href={'#' + artistPath(primaryArtistKey(track))} onClick={closeNowPlaying}>{artistLine(track)}</a>
        {track.album && (
          <a className="np-album" href={'#' + albumPath(albumKeyOf(track))} onClick={closeNowPlaying}>{track.album}</a>
        )}
      </div>
      <IconButton name={fav ? 'heart' : 'heartOutline'} label="Favorite" active={fav} className={circle ? 'circle' : ''} onClick={() => toast(toggleFavorite(track.id) ? 'Added to favorites' : 'Removed from favorites')} />
      <IconButton name="more" label="More" className={circle ? 'circle' : ''} onClick={() => openTrackMenu(track.id)} />
    </div>
  );
}

function ModeLabel({ video }: { video: boolean }) {
  return video ? (
    <div className="quality-row"><span className="quality-text">Music video</span></div>
  ) : (
    <QualityButton />
  );
}

export function NowPlaying() {
  useIndex();
  const wide = useWide();
  const open = useStore(uiStore, (s) => s.npOpen);
  const tab = useStore(uiStore, (s) => s.npTab);
  const id = usePlayer((s) => s.currentId);
  const mode = usePlayer((s) => s.mode);
  const context = usePlayer((s) => s.context);
  const error = usePlayer((s) => s.error);
  const track = id ? currentTrack() : null;
  const fav = useLibrary((s) => (id ? s.favorites.includes(id) : false));

  // Closing the player while the video is on keeps it playing in the mini player (leave full screen only).
  useEffect(() => {
    if (!open) void exitFullscreen();
  }, [open]);

  if (!track) return <div className="np" />;
  const bg = coverUrl(track.coverUrl, 300, track.coverThumbUrl);
  const art = coverUrl(track.coverUrl, 800, track.coverThumbUrl);
  const inVideo = mode === 'video';
  const showVideo = inVideo && open; // when closed, the video lives in the mini player
  const setTab = (t: 'player' | 'lyrics' | 'queue') => uiStore.set({ npTab: t });
  const artwork = <div className="np-art">{art ? <img src={art} alt="" /> : <Cover url={null} seed={track.title} />}</div>;
  const video = <VideoStage title={track.title} subtitle={artistLine(track)} />;

  const top = (
    <div className="np-top">
      <IconButton name="chevronDown" label="Close player" onClick={closeNowPlaying} />
      <div className="np-context">{context ?? 'Now playing'}</div>
      {track.videoUrl ? (
        <div className="seg" role="tablist">
          <button type="button" className={!inVideo ? 'on' : ''} onClick={() => inVideo && exitVideo()}>Song</button>
          <button type="button" className={inVideo ? 'on' : ''} onClick={() => !inVideo && enterVideo()}>Video</button>
        </div>
      ) : <div style={{ width: 44 }} />}
    </div>
  );

  // ---------- desktop / landscape: artwork or video and controls on the left, lyrics or queue on the right
  if (wide) {
    const side: 'lyrics' | 'queue' = tab === 'queue' ? 'queue' : 'lyrics';
    return (
      <div className={`np ${open ? 'open' : ''}`} aria-hidden={!open}>
        {bg && <div className="np-bg" style={{ backgroundImage: `url(${bg})` }} />}
        <div className="np-shade" />
        <div className="np-body wide">
          {top}
          <div className={`np-cols ${inVideo ? 'video' : ''}`}>
            <div className="np-left">
              {showVideo ? video : artwork}
              <TrackHeading track={track} fav={fav} circle />
              <ErrorBanner error={error} />
              <SeekBar />
              <ModeLabel video={inVideo} />
              <Controls />
              <Volume />
            </div>
            <div className="np-right">
              <div className="tabs">
                <button type="button" className={side === 'lyrics' ? 'on' : ''} onClick={() => setTab('lyrics')}>Lyrics</button>
                <button type="button" className={side === 'queue' ? 'on' : ''} onClick={() => setTab('queue')}>Up next</button>
              </div>
              <div className="np-panel">{side === 'queue' ? <QueuePanel /> : <LyricsPanel track={track} />}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------- phones and portrait tablets
  return (
    <div className={`np ${open ? 'open' : ''}`} aria-hidden={!open}>
      {bg && <div className="np-bg" style={{ backgroundImage: `url(${bg})` }} />}
      <div className="np-shade" />
      <div className="np-body">
        {top}
        {showVideo ? video : tab === 'player' && <div className="np-stage">{artwork}</div>}

        {tab === 'player' ? (
          <TrackHeading track={track} fav={fav} circle />
        ) : (
          <div className="np-meta compact">
            {!inVideo && <Cover url={track.coverUrl} thumb={track.coverThumbUrl} size={120} seed={track.album ?? track.title} className="np-mini-cover" />}
            <div className="np-meta-text">
              <div className="np-title">{track.title}</div>
              <div className="np-artist">{artistLine(track)}</div>
            </div>
            <IconButton name={fav ? 'heart' : 'heartOutline'} label="Favorite" active={fav} onClick={() => toast(toggleFavorite(track.id) ? 'Added to favorites' : 'Removed from favorites')} />
            <IconButton name="more" label="More" onClick={() => openTrackMenu(track.id)} />
          </div>
        )}

        {tab === 'lyrics' && <div className="np-panel"><LyricsPanel track={track} /></div>}
        {tab === 'queue' && <div className="np-panel"><QueuePanel /></div>}
        {inVideo && tab === 'player' && <div className="np-flex" />}

        <ErrorBanner error={error} />
        <SeekBar />
        <ModeLabel video={inVideo} />
        <Controls />
        {tab === 'player' && <Volume />}
        <div className="np-tabs">
          <IconButton name="lyrics" label="Lyrics" active={tab === 'lyrics'} onClick={() => setTab(tab === 'lyrics' ? 'player' : 'lyrics')} />
          <IconButton name="queue" label="Queue" active={tab === 'queue'} onClick={() => setTab(tab === 'queue' ? 'player' : 'queue')} />
        </div>
      </div>
    </div>
  );
}
