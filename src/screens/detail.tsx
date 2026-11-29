import { useMemo, useState } from 'react';
import { Carousel, Empty, ScreenHeader, Section } from '../components/common';
import { AlbumCard } from '../components/Cards';
import { Cover } from '../components/Cover';
import { Icon } from '../components/Icon';
import { TrackRow } from '../components/TrackRow';
import { topSongs } from '../data/catalog';
import { formatTotal, plural } from '../lib/format';
import { artistPath, goBack, segments } from '../lib/router';
import { useIndex } from '../state/catalog';
import { downloadTrack, useDownloads } from '../state/downloads';
import { useLibrary } from '../state/library';
import { toast } from '../state/ui';
import type { Track } from '../types';
import { PlayButtons, TrackList } from './lists';

export function AlbumScreen({ route }: { route: string }) {
  const index = useIndex();
  const key = segments(route)[1] ?? '';
  const album = index?.albumByKey.get(key);
  const downloads = useDownloads((s) => s.items);
  if (!index) return null;
  if (!album) return <><ScreenHeader onBack={goBack} /><Empty title="Album not found" /></>;
  const tracks = album.trackIds.map((id) => index.trackById.get(id)!).filter(Boolean);
  const kind = album.kind === 'album' ? 'Album' : album.kind === 'ep' ? 'EP' : 'Single';
  const label = `Playing from ${album.title}`;
  const missing = tracks.filter((t) => !downloads[t.id]);
  const multiDisc = new Set(tracks.map((t) => t.discNo ?? 1)).size > 1;
  return (
    <>
      <ScreenHeader onBack={goBack} />
      <div className="hero album-hero">
        <Cover url={album.coverUrl} thumb={album.coverThumbUrl} size={900} seed={album.title} alt={album.title} className="hero-cover" />
        <h1 className="hero-title">{album.title}</h1>
        <a className="hero-artist" href={'#' + artistPath(album.artistKey)}>{album.albumArtist}</a>
        <div className="hero-meta">
          {kind}{album.year ? ` · ${album.year}` : ''} · {plural(tracks.length, 'track')} · {formatTotal(album.durationSec)}
        </div>
      </div>
      <PlayButtons ids={album.trackIds} label={label} />
      <div className="list">
        {tracks.map((t, i) => (
          <div key={t.id}>
            {multiDisc && (i === 0 || (tracks[i - 1].discNo ?? 1) !== (t.discNo ?? 1)) && <div className="disc-label">Disc {t.discNo ?? 1}</div>}
            <TrackRow track={t} list={album.trackIds} listIndex={i} label={label} number={t.trackNo ?? i + 1} showCover={false} />
          </div>
        ))}
      </div>
      <button
        type="button"
        className="btn ghost wide"
        disabled={!missing.length}
        onClick={() => {
          toast(`Downloading ${plural(missing.length, 'song')}`);
          missing.reduce((p, t) => p.then(() => downloadTrack(t)), Promise.resolve());
        }}
      >
        <Icon name="download" size={20} /> {missing.length ? 'Download album' : 'Album downloaded'}
      </button>
    </>
  );
}

export function ArtistScreen({ route }: { route: string }) {
  const index = useIndex();
  const plays = useLibrary((s) => s.plays);
  const key = segments(route)[1] ?? '';
  const artist = index?.artistByKey.get(key);
  const [more, setMore] = useState(false);
  const top = useMemo(() => (index && artist ? topSongs(index, artist, plays, 8) : []), [index, artist, plays]);
  if (!index) return null;
  if (!artist) return <><ScreenHeader onBack={goBack} /><Empty title="Artist not found" /></>;
  const own = artist.albumKeys.map((k) => index.albumByKey.get(k)!).filter(Boolean).sort((a, b) => b.dateAdded - a.dateAdded);
  const albums = own.filter((a) => a.kind === 'album');
  const singles = own.filter((a) => a.kind !== 'album');
  const appears = artist.appearsOnKeys.map((k) => index.albumByKey.get(k)!).filter(Boolean);
  const videos = Array.from(new Set([...artist.ownTrackIds, ...artist.featuredTrackIds]))
    .map((id) => index.trackById.get(id)!)
    .filter((t): t is Track => !!t && !!t.videoUrl);
  const allIds = Array.from(new Set([...artist.ownTrackIds, ...artist.featuredTrackIds]));
  const longBio = (artist.bio?.length ?? 0) > 180;
  return (
    <>
      <ScreenHeader onBack={goBack} />
      <div className="hero artist-hero">
        <Cover url={artist.imageUrl} size={600} seed={artist.name} alt={artist.name} round className="hero-avatar" />
        <h1 className="hero-title">{artist.name}</h1>
        <div className="hero-meta">{plural(allIds.length, 'song')}{own.length ? ` · ${plural(own.length, 'release')}` : ''}</div>
      </div>
      <PlayButtons ids={allIds} label={`Playing from ${artist.name}`} />

      {top.length > 0 && (
        <Section title="Top songs">
          <div className="list">
            {top.map((t, i) => <TrackRow key={t.id} track={t} list={top.map((x) => x.id)} listIndex={i} label={`Playing from ${artist.name}`} showAlbum />)}
          </div>
        </Section>
      )}
      {albums.length > 0 && <Section title="Albums"><Carousel>{albums.map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel></Section>}
      {singles.length > 0 && <Section title="Singles & EPs"><Carousel>{singles.map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel></Section>}
      {videos.length > 0 && (
        <Section title="Videos">
          <TrackList tracks={videos} label={`Playing from ${artist.name}`} />
        </Section>
      )}
      {appears.length > 0 && <Section title="Featured on"><Carousel>{appears.map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel></Section>}
      {artist.bio && (
        <Section title="About">
          <p className={`bio ${more || !longBio ? '' : 'clamp'}`}>{artist.bio}</p>
          {longBio && <button type="button" className="link-btn" onClick={() => setMore(!more)}>{more ? 'Show less' : 'Show more'}</button>}
        </Section>
      )}
    </>
  );
}

