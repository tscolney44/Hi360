import { artistPath, albumPath, genrePath } from '../lib/router';
import { hashHue, plural } from '../lib/format';
import { coverUrl } from '../lib/covers';
import type { Album, Artist, Genre } from '../types';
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
