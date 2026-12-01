import { artistLine } from '../data/catalog';
import { useRoute } from '../lib/router';
import { useWide } from '../lib/layout';
import { useStore } from '../lib/store';
import { currentTrack, next, toggle, usePlayer } from '../state/player';
import { openNowPlaying, uiStore } from '../state/ui';
import { useIndex } from '../state/catalog';
import { Cover } from './Cover';
import { Icon, type IconName } from './Icon';
import { VideoThumb } from './VideoStage';

export const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: '/', label: 'Home', icon: 'home' },
  { path: '/explore', label: 'Explore', icon: 'explore' },
  { path: '/library', label: 'Library', icon: 'library' },
  { path: '/search', label: 'Search', icon: 'search' },
];

function MiniPlayer() {
  useIndex();
  const id = usePlayer((s) => s.currentId);
  const playing = usePlayer((s) => s.playing);
  const buffering = usePlayer((s) => s.buffering);
  const time = usePlayer((s) => s.time);
  const duration = usePlayer((s) => s.duration);
  const mode = usePlayer((s) => s.mode);
  const npOpen = useStore(uiStore, (s) => s.npOpen);
  const wide = useWide();
  const track = id ? currentTrack() : null;
  if (!track) return null;
  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  return (
    <div className="mini" onClick={() => openNowPlaying()} role="button" tabIndex={0} aria-label="Open player">
      {mode === 'video' && !npOpen && !wide ? (
        <VideoThumb className="mini-video" />
      ) : (
        <Cover url={track.coverUrl} thumb={track.coverThumbUrl} size={120} seed={track.album ?? track.title} className="mini-cover" />
      )}
      <div className="mini-text">
        <div className="mini-title">{track.title}</div>
        <div className="mini-sub">{artistLine(track)}</div>
      </div>
      <button
        type="button"
        className="ibtn"
        aria-label={playing ? 'Pause' : 'Play'}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
      >
        {buffering && !playing ? <span className="spin" /> : <Icon name={playing ? 'pause' : 'play'} size={28} />}
      </button>
      <button
        type="button"
        className="ibtn"
        aria-label="Next"
        onClick={(e) => {
          e.stopPropagation();
          next();
        }}
      >
        <Icon name="next" size={26} />
      </button>
      <div className="mini-progress" style={{ width: pct + '%' }} />
    </div>
  );
}

export function Dock() {
  const route = useRoute();
  const activePath = (p: string) => (p === '/' ? route === '/' || route === '' : route === p || route.startsWith(p + '/'));
  return (
    <div className="dock">
      <MiniPlayer />
      <nav className="nav" aria-label="Main">
        {TABS.map((t) => (
          <a key={t.path} href={'#' + t.path} className={activePath(t.path) ? 'active' : ''}>
            <Icon name={t.icon} size={24} />
            <span>{t.label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
