import { artistLine } from '../data/catalog';
import { formatTime } from '../lib/format';
import { playList, usePlayer } from '../state/player';
import { openTrackMenu } from '../state/ui';
import { useDownloads, useProgress } from '../state/downloads';
import type { Track } from '../types';
import { Cover } from './Cover';
import { Icon } from './Icon';

interface Props {
  track: Track;
  list?: string[]; // queue context; defaults to just this track
  listIndex?: number;
  label?: string; // "Playing from …"
  number?: number | string; // show a track number instead of cover
  showCover?: boolean;
  showAlbum?: boolean;
}

export function TrackRow({ track, list, listIndex, label, number, showCover = true, showAlbum }: Props) {
  const active = usePlayer((s) => s.currentId === track.id);
  const playing = usePlayer((s) => s.playing);
  const downloaded = useDownloads((s) => !!s.items[track.id]);
  const progress = useProgress(track.id);
  const sub = showAlbum && track.album ? `${artistLine(track)} · ${track.album}` : artistLine(track);

  return (
    <div className={`row ${active ? 'active' : ''}`} onClick={() => playList(list ?? [track.id], listIndex ?? 0, { label, shuffle: false })} role="button" tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') playList(list ?? [track.id], listIndex ?? 0, { label, shuffle: false });
      }}
    >
      {number != null && !showCover ? (
        <div className="row-num">
          {active && playing ? <Bars /> : number}
        </div>
      ) : (
        <div className="row-cover">
          <Cover url={track.coverUrl} thumb={track.coverThumbUrl} size={120} seed={track.album ?? track.title} alt="" />
          {active && playing && (
            <div className="row-cover-bars">
              <Bars />
            </div>
          )}
        </div>
      )}
      <div className="row-main">
        <div className="row-title">{track.title}</div>
        <div className="row-sub">
          {downloaded && <Icon name="check" size={13} className="dl-ok" />}
          {progress != null && <span className="dl-pct">{Math.round(progress * 100)}% · </span>}
          {sub}
        </div>
      </div>
      {track.durationSec ? <div className="row-dur">{formatTime(track.durationSec)}</div> : null}
      <button
        type="button"
        className="ibtn"
        aria-label="More options"
        onClick={(e) => {
          e.stopPropagation();
          openTrackMenu(track.id);
        }}
      >
        <Icon name="more" size={22} />
      </button>
    </div>
  );
}

export function Bars() {
  return (
    <span className="bars" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
