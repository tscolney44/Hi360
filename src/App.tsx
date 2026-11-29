import { useEffect, useRef } from 'react';
import { Dock } from './components/Dock';
import { Empty } from './components/common';
import { NowPlaying } from './components/NowPlaying';
import { PlayerBar } from './components/PlayerBar';
import { SheetHost, Toast } from './components/Sheets';
import { Sidebar } from './components/Sidebar';
import { useShortcuts } from './lib/keys';
import { segments, useRoute } from './lib/router';
import { useStore } from './lib/store';
import { catalogStore, initCatalog, syncCatalog, syncIfStale, useIndex } from './state/catalog';
import { currentTrack, restoreSession, usePlayer } from './state/player';
import { artistLine } from './data/catalog';
import { useSettings } from './state/settings';
import { closeNowPlaying } from './state/ui';
import { AlbumScreen, ArtistScreen } from './screens/detail';
import {
  ExploreScreen, FavoritesScreen, GenreScreen, HomeScreen, LibraryScreen, PlaylistScreen, SearchScreen,
} from './screens/lists';
import { SettingsRouter } from './screens/settings';

function Screen({ route }: { route: string }) {
  switch (segments(route)[0] ?? '') {
    case 'explore': return <ExploreScreen />;
    case 'library': return <LibraryScreen />;
    case 'search': return <SearchScreen />;
    case 'album': return <AlbumScreen route={route} />;
    case 'artist': return <ArtistScreen route={route} />;
    case 'genre': return <GenreScreen route={route} />;
    case 'favorites': return <FavoritesScreen />;
    case 'playlist': return <PlaylistScreen route={route} />;
    case 'settings': return <SettingsRouter route={route} />;
    default: return <HomeScreen />;
  }
}

export default function App() {
  const route = useRoute();
  const index = useIndex();
  const status = useStore(catalogStore, (s) => s.status);
  const error = useStore(catalogStore, (s) => s.error);
  const offline = useStore(catalogStore, (s) => s.offline);
  const syncing = useStore(catalogStore, (s) => s.syncing);
  const reduce = useSettings((s) => s.reduceEffects);
  const scroller = useRef<HTMLElement>(null);
  const currentId = usePlayer((s) => s.currentId);
  useShortcuts();

  useEffect(() => {
    void initCatalog();
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncIfStale();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const hasIndex = !!index;
  useEffect(() => {
    if (hasIndex) restoreSession();
  }, [hasIndex]);

  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
    closeNowPlaying();
  }, [route]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-fx', reduce);
  }, [reduce]);

  // Browser tab / window title follows the song that is playing.
  useEffect(() => {
    const t = currentId ? currentTrack() : null;
    document.title = t ? `${t.title} · ${artistLine(t)}` : 'Hi360';
  }, [currentId, index]);

  return (
    <div className={`app ${currentId ? 'has-track' : ''}`}>
      <Sidebar />
      <main className="scroller" ref={scroller}>
        <div className="screen">
          {offline && index && <div className="banner">Offline · showing your saved catalog</div>}
          {index ? (
            <Screen route={route} />
          ) : status === 'error' ? (
            <Empty
              title="Couldn’t load your music"
              text={error ?? 'Check your connection and try again.'}
              action={<button type="button" className="btn primary" onClick={() => void syncCatalog(true)}>Try again</button>}
            />
          ) : (
            <div className="boot"><span className="spin big" /><p>{syncing ? 'Loading your catalog…' : 'Starting…'}</p></div>
          )}
        </div>
      </main>
      <Dock />
      <PlayerBar />
      <NowPlaying />
      <SheetHost />
      <Toast />
    </div>
  );
}
