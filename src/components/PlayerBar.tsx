import { artistLine, primaryArtistKey } from '../data/catalog';
import { artistPath } from '../lib/router';
import { useIndex } from '../state/catalog';
import { toggleFavorite, useLibrary } from '../state/library';
import { currentTrack, usePlayer } from '../state/player';
import { openNowPlaying, openTrackMenu, toast } from '../state/ui';
import { Cover } from './Cover';
import { Controls, QualityButton, SeekBar, Volume } from './PlayerControls';
import { IconButton } from './common';

/** Desktop player bar along the bottom of the window (hidden on narrow screens). */
export function PlayerBar() {
  useIndex();
  const id = usePlayer((s) => s.currentId);
  const mode = usePlayer((s) => s.mode);
  const fav = useLibrary((s) => (id ? s.favorites.includes(id) : false));
  const track = id ? currentTrack() : null;
  if (!track) return null;
  return (
    <div className="pbar" role="region" aria-label="Player">
      <div className="pb-left">
        <button type="button" className="pb-cover" aria-label="Open player" onClick={() => openNowPlaying()}>
          <Cover url={track.coverUrl} thumb={track.coverThumbUrl} size={120} seed={track.album ?? track.title} />
        </button>
        <div className="pb-text">
          <div className="pb-title">{track.title}</div>
          <a className="pb-artist" href={'#' + artistPath(primaryArtistKey(track))}>{artistLine(track)}</a>
        </div>
        <IconButton name={fav ? 'heart' : 'heartOutline'} label="Favorite" active={fav} onClick={() => toast(toggleFavorite(track.id) ? 'Added to favorites' : 'Removed from favorites')} />
        <IconButton name="more" label="More" onClick={() => openTrackMenu(track.id)} />
      </div>
      <div className="pb-center">
        {mode === 'audio' ? (
          <>
            <Controls compact />
            <SeekBar inline />
          </>
        ) : (
          <button type="button" className="btn soft" onClick={() => openNowPlaying()}>Playing video · open player</button>
        )}
      </div>
      <div className="pb-right">
        {mode === 'audio' && <QualityButton short />}
        <IconButton name="lyrics" label="Lyrics" onClick={() => openNowPlaying('lyrics')} />
        <IconButton name="queue" label="Queue" onClick={() => openNowPlaying('queue')} />
        <Volume />
        <IconButton name="expand" label="Open player" onClick={() => openNowPlaying()} />
      </div>
    </div>
  );
}
