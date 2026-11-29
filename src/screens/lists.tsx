import { useMemo } from 'react';
import { Carousel, Empty, ScreenHeader, Section } from '../components/common';
import { AlbumCard, ArtistCard, FeatureCard, GenreCard } from '../components/Cards';
import { Icon } from '../components/Icon';
import { TrackRow } from '../components/TrackRow';
import { search } from '../data/catalog';
import { formatBytes, formatTotal, plural } from '../lib/format';
import { goBack, navigate, playlistPath, segments } from '../lib/router';
import { useIndex } from '../state/catalog';
import { removeDownload, useDownloads } from '../state/downloads';
import { clearSearches, deletePlaylist, pushSearch, renamePlaylist, useLibrary } from '../state/library';
import { playList } from '../state/player';
import { uiStore } from '../state/ui';
import type { Track } from '../types';
import { useState } from 'react';

function PlayButtons({ ids, label }: { ids: string[]; label: string }) {
  return (
    <div className="play-buttons">
      <button type="button" className="btn primary" disabled={!ids.length} onClick={() => playList(ids, 0, { label, shuffle: false })}>
        <Icon name="play" size={20} /> Play
      </button>
      <button type="button" className="btn soft" disabled={!ids.length} onClick={() => playList(ids, 0, { label, shuffle: true })}>
        <Icon name="shuffle" size={20} /> Shuffle
      </button>
    </div>
  );
}

function TrackList({ tracks, label, showAlbum }: { tracks: Track[]; label: string; showAlbum?: boolean }) {
  const ids = useMemo(() => tracks.map((t) => t.id), [tracks]);
  return (
    <div className="list">
      {tracks.map((t, i) => (
        <TrackRow key={t.id + i} track={t} list={ids} listIndex={i} label={label} showAlbum={showAlbum} />
      ))}
    </div>
  );
}

export function HomeScreen() {
  const index = useIndex();
  const history = useLibrary((s) => s.history);
  const favCount = useLibrary((s) => s.favorites.length);
  const recents = useMemo(
    () => (index ? history.map((id) => index.trackById.get(id)).filter((t): t is Track => !!t).slice(0, 8) : []),
    [index, history],
  );
  if (!index) return null;
  if (!index.tracks.length)
    return <Empty title="Your catalog is empty" text="Add songs to the Tracks tab of your sheet and they will show up here." />;
  const picks = index.newestAlbums.slice(0, 6);
  const artistsWithImages = index.artists.filter((a) => a.ownTrackIds.length || a.albumKeys.length).slice(0, 12);
  return (
    <>
      <header className="home-head">
        <img src="./icon-192.png" alt="" className="home-logo" />
        <span className="home-name">Hi360</span>
      </header>

      <Section title="Top picks for you">
        <Carousel>{picks.map((a) => <FeatureCard key={a.key} album={a} />)}</Carousel>
      </Section>

      {recents.length > 0 && (
        <Section title="Recents">
          <div className="list">
            {recents.map((t, i) => (
              <TrackRow key={t.id} track={t} list={recents.map((x) => x.id)} listIndex={i} label="Recents" />
            ))}
          </div>
        </Section>
      )}

      {favCount > 0 && (
        <a className="shortcut" href="#/favorites">
          <Icon name="heart" size={22} />
          <span>Favorites</span>
          <small>{plural(favCount, 'song')}</small>
          <Icon name="chevronRight" size={20} />
        </a>
      )}

      <Section title="Recently added">
        <Carousel>{index.newestAlbums.slice(0, 14).map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel>
      </Section>

      {index.genres.length > 0 && (
        <Section title="Browse by genre">
          <div className="chips">
            {index.genres.slice(0, 12).map((g) => (
              <a key={g.key} className="chip" href={'#/genre/' + encodeURIComponent(g.key)}>{g.name}</a>
            ))}
          </div>
        </Section>
      )}

      {artistsWithImages.length > 0 && (
        <Section title="Artists">
          <Carousel>{artistsWithImages.map((a) => <ArtistCard key={a.key} artist={a} />)}</Carousel>
        </Section>
      )}
    </>
  );
}

export function ExploreScreen() {
  const index = useIndex();
  if (!index) return null;
  const singles = index.newestAlbums.filter((a) => a.kind !== 'album');
  return (
    <>
      <ScreenHeader title="Explore" />
      <Section title="New releases">
        <Carousel>{index.newestAlbums.slice(0, 16).map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel>
      </Section>
      {index.genres.length > 0 && (
        <Section title="Genres">
          <div className="genre-grid">{index.genres.map((g) => <GenreCard key={g.key} genre={g} />)}</div>
        </Section>
      )}
      {singles.length > 0 && (
        <Section title="Singles & EPs">
          <Carousel>{singles.slice(0, 16).map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel>
        </Section>
      )}
      {index.videos.length > 0 && (
        <Section title="Videos">
          <TrackList tracks={index.videos.slice(0, 20)} label="Videos" />
        </Section>
      )}
      {index.artists.length > 0 && (
        <Section title="Artists">
          <Carousel>{index.artists.slice(0, 20).map((a) => <ArtistCard key={a.key} artist={a} />)}</Carousel>
        </Section>
      )}
    </>
  );
}

export function GenreScreen({ route }: { route: string }) {
  const index = useIndex();
  const key = segments(route)[1] ?? '';
  const genre = index?.genres.find((g) => g.key === key);
  if (!index) return null;
  if (!genre) return <><ScreenHeader onBack={goBack} /><Empty title="Genre not found" /></>;
  const tracks = genre.trackIds.map((id) => index.trackById.get(id)!).filter(Boolean);
  return (
    <>
      <ScreenHeader title={genre.name} onBack={goBack} />
      <PlayButtons ids={genre.trackIds} label={`Playing from ${genre.name}`} />
      <TrackList tracks={tracks} label={`Playing from ${genre.name}`} showAlbum />
    </>
  );
}

export function SearchScreen() {
  const index = useIndex();
  const [q, setQ] = useState('');
  const recent = useLibrary((s) => s.recentSearches);
  const results = useMemo(() => (index && q.trim() ? search(index, q) : null), [index, q]);
  if (!index) return null;
  const ids = results?.tracks.map((t) => t.id) ?? [];
  return (
    <>
      <div className="search-bar">
        <Icon name="search" size={22} />
        <input
          autoFocus
          type="search"
          placeholder="Songs, albums, artists"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onBlur={() => pushSearch(q)}
          onKeyDown={(e) => e.key === 'Enter' && pushSearch(q)}
        />
        {q && <button type="button" className="ibtn" aria-label="Clear" onClick={() => setQ('')}><Icon name="close" size={20} /></button>}
      </div>
      {!results && (
        <>
          {recent.length > 0 ? (
            <Section title="Recent searches" action={<button type="button" className="link-btn" onClick={clearSearches}>Clear</button>}>
              <div className="chips">
                {recent.map((r) => <button key={r} type="button" className="chip" onClick={() => setQ(r)}>{r}</button>)}
              </div>
            </Section>
          ) : (
            <Empty title="Search your library" text="Find songs by title, artist, album or genre." />
          )}
        </>
      )}
      {results && !results.tracks.length && !results.albums.length && !results.artists.length && (
        <Empty title="No results" text={`Nothing matches “${q}”.`} />
      )}
      {results && results.artists.length > 0 && (
        <Section title="Artists"><Carousel>{results.artists.map((a) => <ArtistCard key={a.key} artist={a} />)}</Carousel></Section>
      )}
      {results && results.albums.length > 0 && (
        <Section title="Albums"><Carousel>{results.albums.map((a) => <AlbumCard key={a.key} album={a} />)}</Carousel></Section>
      )}
      {results && results.tracks.length > 0 && (
        <Section title="Songs">
          <div className="list">
            {results.tracks.map((t, i) => <TrackRow key={t.id} track={t} list={ids} listIndex={i} label="Search results" showAlbum />)}
          </div>
        </Section>
      )}
    </>
  );
}

export function LibraryScreen() {
  const index = useIndex();
  const favCount = useLibrary((s) => s.favorites.length);
  const dlCount = useDownloads((s) => Object.keys(s.items).length);
  const listened = useLibrary((s) => s.listenedSec);
  const plays = useLibrary((s) => s.plays);
  const playlists = useLibrary((s) => s.playlists);
  const totalPlays = Object.values(plays).reduce((a, b) => a + b, 0);
  if (!index) return null;
  return (
    <>
      <ScreenHeader title="Library" right={<a className="ibtn" href="#/settings" aria-label="Settings"><Icon name="settings" size={24} /></a>} />
      <div className="stats-card">
        <div className="stats-kicker">YOUR LISTENING</div>
        <div className="stats-big">{Math.floor(listened / 60).toLocaleString()}</div>
        <div className="stats-label">minutes listened</div>
        <div className="stats-foot">{plural(totalPlays, 'play')} · {plural(index.tracks.length, 'song')} in the catalog</div>
      </div>
      <a className="shortcut" href="#/favorites"><Icon name="heart" size={22} /><span>Favorites</span><small>{favCount}</small><Icon name="chevronRight" size={20} /></a>
      <a className="shortcut" href="#/downloads"><Icon name="download" size={22} /><span>Downloads</span><small>{dlCount}</small><Icon name="chevronRight" size={20} /></a>
      <div className="shortcut disabled"><Icon name="phone" size={22} /><span>Local music</span><small>Android app only</small></div>
      <Section title="Playlists">
        <div className="playlist-grid">
          <button type="button" className="playlist-new" onClick={() => uiStore.set({ sheet: { kind: 'new-playlist' } })}>
            <Icon name="add" size={34} />
            <span>New playlist</span>
          </button>
          {playlists.map((p) => (
            <a key={p.id} className="playlist-card" href={'#' + playlistPath(p.id)}>
              <Icon name="queue" size={28} />
              <div className="card-title">{p.name}</div>
              <div className="card-sub">{plural(p.trackIds.length, 'song')}</div>
            </a>
          ))}
        </div>
      </Section>
    </>
  );
}

export function FavoritesScreen() {
  const index = useIndex();
  const favs = useLibrary((s) => s.favorites);
  const tracks = useMemo(() => (index ? favs.map((id) => index.trackById.get(id)).filter((t): t is Track => !!t) : []), [index, favs]);
  return (
    <>
      <ScreenHeader title="Favorites" onBack={goBack} />
      {tracks.length ? (
        <>
          <PlayButtons ids={tracks.map((t) => t.id)} label="Playing from Favorites" />
          <TrackList tracks={tracks} label="Playing from Favorites" showAlbum />
        </>
      ) : <Empty title="No favorites yet" text="Tap the heart on a song to save it here. Favorites stay on this device." />}
    </>
  );
}

export function DownloadsScreen() {
  const index = useIndex();
  const items = useDownloads((s) => s.items);
  const tracks = useMemo(() => (index ? Object.keys(items).map((id) => index.trackById.get(id)).filter((t): t is Track => !!t) : []), [index, items]);
  const bytes = Object.values(items).reduce((n, d) => n + d.size, 0);
  return (
    <>
      <ScreenHeader title="Downloads" onBack={goBack} />
      {tracks.length ? (
        <>
          <p className="muted">{plural(tracks.length, 'song')} · {formatBytes(bytes)} · AAC/Ogg for offline on web</p>
          <PlayButtons ids={tracks.map((t) => t.id)} label="Playing from Downloads" />
          <TrackList tracks={tracks} label="Playing from Downloads" showAlbum />
          <button type="button" className="btn ghost wide" onClick={() => tracks.forEach((t) => void removeDownload(t.id))}>Remove all downloads</button>
        </>
      ) : <Empty title="Nothing downloaded" text="Use the ⋯ menu on a song to download it for offline listening. Lossless downloads are available in the Android app." />}
    </>
  );
}

export function PlaylistScreen({ route }: { route: string }) {
  const index = useIndex();
  const id = segments(route)[1] ?? '';
  const playlist = useLibrary((s) => s.playlists.find((p) => p.id === id));
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  if (!index) return null;
  if (!playlist) return <><ScreenHeader onBack={goBack} /><Empty title="Playlist not found" /></>;
  const tracks = playlist.trackIds.map((t) => index.trackById.get(t)).filter((t): t is Track => !!t);
  const total = tracks.reduce((n, t) => n + (t.durationSec ?? 0), 0);
  return (
    <>
      <ScreenHeader
        title={playlist.name}
        onBack={goBack}
        right={
          <>
            <button type="button" className="link-btn" onClick={() => { setName(playlist.name); setEditing(!editing); }}>Rename</button>
            <button type="button" className="link-btn danger" onClick={() => { deletePlaylist(playlist.id); navigate('/library'); }}>Delete</button>
          </>
        }
      />
      {editing && (
        <div className="inline-edit">
          <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn primary" onClick={() => { renamePlaylist(playlist.id, name); setEditing(false); }}>Save</button>
        </div>
      )}
      <p className="muted">{plural(tracks.length, 'song')}{total ? ` · ${formatTotal(total)}` : ''}</p>
      {tracks.length ? (
        <>
          <PlayButtons ids={tracks.map((t) => t.id)} label={`Playing from ${playlist.name}`} />
          <TrackList tracks={tracks} label={`Playing from ${playlist.name}`} showAlbum />
        </>
      ) : <Empty title="Empty playlist" text="Use the ⋯ menu on any song and choose “Add to playlist”." />}
    </>
  );
}

export { PlayButtons, TrackList };
