import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Carousel, Empty, ScreenHeader, Section } from '../components/common';
import { AlbumCard, TallArtistCard, VideoCard } from '../components/Cards';
import { Icon } from '../components/Icon';
import { Cover } from '../components/Cover';
import { TrackRow } from '../components/TrackRow';
import { topSongs, type Index } from '../data/catalog';
import { coverUrl } from '../lib/covers';
import { useTint } from '../lib/tint';
import { formatTotal, plural } from '../lib/format';
import { albumPath, artistPath, artistSectionPath, goBack, segments } from '../lib/router';
import { useIndex } from '../state/catalog';
import { useLibrary } from '../state/library';
import { addToQueue, playList } from '../state/player';
import { openNowPlaying, toast } from '../state/ui';
import type { Album, Artist, Track } from '../types';
import { PlayButtons, TrackList } from './lists';

export function AlbumScreen({ route }: { route: string }) {
  const index = useIndex();
  const key = segments(route)[1] ?? '';
  const album = index?.albumByKey.get(key);
  if (!index) return null;
  if (!album) return <><ScreenHeader onBack={goBack} /><Empty title="Album not found" /></>;
  const tracks = album.trackIds.map((id) => index.trackById.get(id)!).filter(Boolean);
  const kind = album.kind === 'album' ? 'Album' : album.kind === 'ep' ? 'EP' : 'Single';
  const label = `Playing from ${album.title}`;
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
    </>
  );
}

const SECTION_TITLES: Record<string, string> = {
  songs: 'Top songs',
  albums: 'Albums',
  singles: 'Singles & EPs',
  videos: 'Videos',
  appears: 'Featured on',
  similar: 'Fans might also like',
};

interface ArtistData {
  allIds: string[];
  own: Album[];
  albums: Album[];
  singles: Album[];
  appears: Album[];
  videos: Track[];
  similar: { artist: Artist; pic: string | null }[];
  pic: string | null;
}

function artistData(index: Index, artist: Artist): ArtistData {
  const own = artist.albumKeys.map((k) => index.albumByKey.get(k)!).filter(Boolean).sort((a, b) => b.dateAdded - a.dateAdded);
  const allIds = Array.from(new Set([...artist.ownTrackIds, ...artist.featuredTrackIds]));
  const tracks = allIds.map((id) => index.trackById.get(id)!).filter(Boolean);
  const genres = new Set(artist.ownTrackIds.map((id) => index.trackById.get(id)?.genre?.trim().toLowerCase()).filter((g): g is string => !!g));
  const similar = genres.size
    ? index.artists
        .filter((a) => a.key !== artist.key)
        .map((a) => ({
          artist: a,
          score: a.ownTrackIds.filter((id) => genres.has(index.trackById.get(id)?.genre?.trim().toLowerCase() ?? '')).length,
        }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || a.artist.name.localeCompare(b.artist.name))
        .slice(0, 12)
        .map(({ artist: a }) => ({ artist: a, pic: a.imageUrl ?? index.albumByKey.get(a.albumKeys[0] ?? '')?.coverUrl ?? null }))
    : [];
  return {
    allIds,
    own,
    albums: own.filter((a) => a.kind === 'album'),
    singles: own.filter((a) => a.kind !== 'album'),
    appears: artist.appearsOnKeys.map((k) => index.albumByKey.get(k)!).filter(Boolean),
    videos: tracks.filter((t) => !!t.videoUrl),
    similar,
    pic: artist.imageUrl ?? own[0]?.coverUrl ?? null,
  };
}

export function ArtistScreen({ route }: { route: string }) {
  return segments(route)[2] ? <ArtistSection route={route} /> : <ArtistMain route={route} />;
}

function ArtistMain({ route }: { route: string }) {
  const index = useIndex();
  const plays = useLibrary((s) => s.plays);
  const key = segments(route)[1] ?? '';
  const artist = index?.artistByKey.get(key);
  const [more, setMore] = useState(false);
  const [solid, setSolid] = useState(false);
  const nameRef = useRef<HTMLDivElement>(null);
  const data = useMemo(() => (index && artist ? artistData(index, artist) : null), [index, artist]);
  const top = useMemo(() => (index && artist ? topSongs(index, artist, plays, 12) : []), [index, artist, plays]);
  const tint = useTint(data?.pic ?? null, artist?.name ?? '');

  // The top bar shows the artist name once the big name has scrolled away.
  useEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSolid(!e.isIntersecting), { rootMargin: '-72px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [artist]);

  if (!index) return null;
  if (!artist || !data) return <><ScreenHeader onBack={goBack} /><Empty title="Artist not found" /></>;
  const label = `Playing from ${artist.name}`;
  const latest = data.own[0];
  const heroSrc = coverUrl(data.pic, 1100);
  const longBio = (artist.bio?.length ?? 0) > 180;
  const totalPlays = data.allIds.reduce((n, id) => n + (plays[id] ?? 0), 0);
  const showAll = (section: string, n: number, min = 3) =>
    n > min ? <a className="link-btn" href={'#' + artistSectionPath(artist.key, section)}>Show all</a> : undefined;
  const playVideo = (i: number) => {
    playList(data.videos.map((t) => t.id), i, { label, shuffle: false, video: true });
    openNowPlaying();
  };

  return (
    <div className="artist-page" style={{ '--tint': tint.top, '--tint2': tint.bottom } as CSSProperties}>
      <div className={`artist-bar ${solid ? 'solid' : ''}`}>
        <button type="button" className="round-btn dark" aria-label="Back" onClick={goBack}><Icon name="back" size={24} /></button>
        <div className="artist-bar-title">{artist.name}</div>
      </div>

      <div className="artist-hero">
        {heroSrc ? <img src={heroSrc} alt="" /> : <div className="artist-hero-ph" style={{ background: `linear-gradient(160deg, ${tint.top}, ${tint.bottom})` }} />}
        <div className="artist-hero-text" ref={nameRef}>
          <h1 className="artist-name">{artist.name}</h1>
        </div>
      </div>

      <div className="artist-actions">
        <button type="button" className="act" aria-label="Shuffle" onClick={() => playList(data.allIds, 0, { label, shuffle: true })}><Icon name="shuffle" size={24} /></button>
        <button type="button" className="act big" aria-label="Play" onClick={() => playList(data.allIds, 0, { label, shuffle: false })}><Icon name="play" size={38} /></button>
        <button
          type="button"
          className="act"
          aria-label="Add all to queue"
          onClick={() => {
            data.allIds.forEach(addToQueue);
            toast(`Added ${plural(data.allIds.length, 'song')} to the queue`);
          }}
        >
          <Icon name="queue" size={24} />
        </button>
      </div>

      {latest && (
        <a className="latest" href={'#' + albumPath(latest.key)}>
          <Cover url={latest.coverUrl} thumb={latest.coverThumbUrl} size={300} seed={latest.title} className="latest-cover" />
          <div className="latest-text">
            <div className="latest-kind">{latest.kind === 'album' ? 'Album' : latest.kind === 'ep' ? 'EP' : 'Single'}{latest.year ? ` · ${latest.year}` : ''}</div>
            <div className="latest-title">{latest.title}</div>
            <div className="latest-sub">Latest release</div>
          </div>
          <span
            className="latest-play"
            role="button"
            aria-label={`Play ${latest.title}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              playList(latest.trackIds, 0, { label: `Playing from ${latest.title}`, shuffle: false });
            }}
          >
            <Icon name="play" size={24} />
          </span>
        </a>
      )}

      {top.length > 0 && (
        <Section title="Top songs" action={showAll('songs', data.allIds.length, 12)}>
          <div className="top-songs">
            {top.map((t, i) => <TrackRow key={t.id} track={t} list={top.map((x) => x.id)} listIndex={i} label={label} />)}
          </div>
        </Section>
      )}
      {data.albums.length > 0 && <Section title="Albums" action={showAll('albums', data.albums.length)}><Carousel>{data.albums.map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel></Section>}
      {data.singles.length > 0 && <Section title="Singles & EPs" action={showAll('singles', data.singles.length)}><Carousel>{data.singles.map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel></Section>}
      {data.videos.length > 0 && (
        <Section title="Videos" action={showAll('videos', data.videos.length, 2)}>
          <Carousel>{data.videos.map((t, i) => <VideoCard key={t.id} track={t} onPlay={() => playVideo(i)} />)}</Carousel>
        </Section>
      )}
      {data.appears.length > 0 && <Section title="Featured on" action={showAll('appears', data.appears.length)}><Carousel>{data.appears.map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel></Section>}
      {data.similar.length > 0 && (
        <Section title="Fans might also like" action={showAll('similar', data.similar.length)}>
          <Carousel>{data.similar.map((x) => <TallArtistCard key={x.artist.key} artist={x.artist} pic={x.pic} />)}</Carousel>
        </Section>
      )}

      <Section title="About the artist">
        {artist.bio && (
          <>
            <p className={`bio ${more || !longBio ? '' : 'clamp'}`}>{artist.bio}</p>
            {longBio && <button type="button" className="link-btn" onClick={() => setMore(!more)}>{more ? 'Less' : 'More'}</button>}
          </>
        )}
        <div className="chips about-chips">
          <span className="chip">{plural(data.allIds.length, 'song')}</span>
          {data.own.length > 0 && <span className="chip">{plural(data.own.length, 'release')}</span>}
          {data.videos.length > 0 && <span className="chip">{plural(data.videos.length, 'video')}</span>}
          {totalPlays > 0 && <span className="chip">You played {plural(totalPlays, 'time')}</span>}
        </div>
      </Section>
    </div>
  );
}

function ArtistSection({ route }: { route: string }) {
  const index = useIndex();
  const plays = useLibrary((s) => s.plays);
  const [, key = '', section = ''] = segments(route);
  const artist = index?.artistByKey.get(key);
  const data = useMemo(() => (index && artist ? artistData(index, artist) : null), [index, artist]);
  if (!index) return null;
  if (!artist || !data || !SECTION_TITLES[section]) return <><ScreenHeader onBack={goBack} /><Empty title="Nothing here" /></>;
  const label = `Playing from ${artist.name}`;
  let body: ReactNode = null;
  if (section === 'songs') body = <TrackList tracks={topSongs(index, artist, plays, 500)} label={label} />;
  else if (section === 'albums') body = <div className="grid-cards">{data.albums.map((a) => <AlbumCard key={a.key} album={a} />)}</div>;
  else if (section === 'singles') body = <div className="grid-cards">{data.singles.map((a) => <AlbumCard key={a.key} album={a} />)}</div>;
  else if (section === 'appears') body = <div className="grid-cards">{data.appears.map((a) => <AlbumCard key={a.key} album={a} />)}</div>;
  else if (section === 'similar') body = <div className="grid-cards">{data.similar.map((x) => <TallArtistCard key={x.artist.key} artist={x.artist} pic={x.pic} />)}</div>;
  else if (section === 'videos') {
    body = (
      <div className="grid-cards wide">
        {data.videos.map((t, i) => (
          <VideoCard
            key={t.id}
            track={t}
            onPlay={() => {
              playList(data.videos.map((v) => v.id), i, { label, shuffle: false, video: true });
              openNowPlaying();
            }}
          />
        ))}
      </div>
    );
  }
  const empty = (section === 'songs' ? 1 : (data as unknown as Record<string, unknown[]>)[section]?.length ?? 0) === 0;
  return (
    <>
      <ScreenHeader title={SECTION_TITLES[section]} onBack={goBack} />
      <div className="muted small section-artist"><a href={'#' + artistPath(artist.key)}>{artist.name}</a></div>
      {empty ? <Empty title="Nothing here yet" /> : body}
    </>
  );
}
