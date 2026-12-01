import { artistPath, albumPath, genrePath } from '../lib/router';
import { formatTime } from '../lib/format';
import { artistLine } from '../data/catalog';
import { hashHue, plural } from '../lib/format';
import { coverUrl } from '../lib/covers';
import type { Album, Artist, Genre, Track } from '../types';
import { playList } from '../state/player';
import { Cover } from './Cover';
import { Icon } from './Icon';

export function AlbumCard({ album }: { album: Album }) {
  const kind = album.kind === 'album' ? 'Album' : album.kind === 'ep' ? 'EP' : 'Single';
  return (
    <a className="card" href={'#' + albumPath(album.key)}>
      <div className="card-art">
        <Cover url={album.coverUrl} thumb={album.coverThumbUrl} size={400} seed={album.title} alt={album.title} />
        <span
          className="card-play"
          role="button"
          aria-label={`Play ${album.title}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            playList(album.trackIds, 0, { label: `Playing from ${album.title}`, shuffle: false });
          }}
        >
          <Icon name="play" size={24} />
        </span>
      </div>
      <div className="card-title">{album.title}</div>
      <div className="card-sub">
        {kind}
        {album.year ? ` · ${album.year}` : ''}
      </div>
    </a>
  );
}

export function ArtistCard({ artist }: { artist: Artist }) {
  return (
    <a className="card artist" href={'#' + artistPath(artist.key)}>
      <Cover url={artist.imageUrl} size={400} seed={artist.name} alt={artist.name} round />
      <div className="card-title center">{artist.name}</div>
    </a>
  );
}

/** Large "Top pick" card, styled after the reference home screen. */
export function FeatureCard({ album }: { album: Album }) {
  const src = coverUrl(album.coverUrl, 700, album.coverThumbUrl);
  const kind = album.kind === 'album' ? 'Album' : album.kind === 'ep' ? 'EP' : 'Single';
  return (
    <a className="feature" href={'#' + albumPath(album.key)}>
      {src ? <img src={src} alt="" loading="lazy" /> : <div className="feature-ph" style={{ background: `linear-gradient(145deg, hsl(${hashHue(album.title)} 45% 30%), #111)` }} />}
      <div className="feature-shade" />
      <div className="feature-text">
        <div className="feature-kicker">New from {album.albumArtist}</div>
        <div className="feature-title">{album.title}</div>
        <div className="feature-sub">
          {kind}
          {album.year ? ` · ${album.year}` : ''}
        </div>
      </div>
    </a>
  );
}

export function GenreCard({ genre }: { genre: Genre }) {
  const h = hashHue(genre.key);
  return (
    <a className="genre" href={'#' + genrePath(genre.key)} style={{ background: `linear-gradient(135deg, hsl(${h} 55% 38%), hsl(${(h + 50) % 360} 55% 22%))` }}>
      <span className="genre-name">{genre.name}</span>
      <span className="genre-count">{plural(genre.trackIds.length, 'song')}</span>
    </a>
  );
}

/** A music video: 16:9 picture with a play badge; tapping it plays the video. */
export function VideoCard({ track, onPlay }: { track: Track; onPlay: () => void }) {
  const src = coverUrl(track.coverUrl, 700, track.coverThumbUrl);
  return (
    <button type="button" className="vcard" onClick={onPlay}>
      <div className="vcard-art" style={{ background: `linear-gradient(145deg, hsl(${hashHue(track.title)} 45% 28%), #111)` }}>
        {src && <img src={src} alt="" loading="lazy" />}
        <span className="vcard-badge"><Icon name="play" size={20} /></span>
        {track.durationSec ? <span className="vcard-time">{formatTime(track.durationSec)}</span> : null}
      </div>
      <div className="card-title">{track.title}</div>
      <div className="card-sub">{artistLine(track)}</div>
    </button>
  );
}

/** Artist with a portrait picture (used for "Fans might also like"). */
export function TallArtistCard({ artist, pic }: { artist: Artist; pic: string | null }) {
  const src = coverUrl(pic, 500);
  const count = artist.ownTrackIds.length + artist.featuredTrackIds.length;
  return (
    <a className="card tall" href={'#' + artistPath(artist.key)}>
      <div className="tall-photo" style={{ background: `linear-gradient(160deg, hsl(${hashHue(artist.name)} 40% 30%), #111)` }}>
        {src ? <img src={src} alt={artist.name} loading="lazy" /> : <Icon name="note" className="cover-ph" />}
      </div>
      <div className="card-title">{artist.name}</div>
      <div className="card-sub">{plural(count, 'song')}</div>
    </a>
  );
}
