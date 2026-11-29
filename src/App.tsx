import { useEffect, useRef } from 'react';
import { Dock } from './components/Dock';
import { Empty } from './components/common';
import { NowPlaying } from './components/NowPlaying';
import { SheetHost, Toast } from './components/Sheets';
import { segments, useRoute } from './lib/router';
import { useStore } from './lib/store';
import { catalogStore, initCatalog, syncCatalog, syncIfStale, useIndex } from './state/catalog';
import { restoreSession } from './state/player';
import { useSettings } from './state/settings';
import { closeNowPlaying } from './state/ui';
import { AlbumScreen, ArtistScreen } from './screens/detail';
import {
  DownloadsScreen, ExploreScreen, FavoritesScreen, GenreScreen, HomeScreen, LibraryScreen, PlaylistScreen, SearchScreen,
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
    case 'downloads': return <DownloadsScreen />;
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

  return (
    <div className="app">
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
      <NowPlaying />
      <SheetHost />
      <Toast />
    </div>
  );
}
