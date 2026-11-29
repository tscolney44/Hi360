import { playlistPath, useRoute } from '../lib/router';
import { useLibrary } from '../state/library';
import { uiStore } from '../state/ui';
import { TABS } from './Dock';
import { Icon } from './Icon';

/** Desktop navigation (hidden on narrow screens, where the bottom dock is used instead). */
export function Sidebar() {
  const route = useRoute();
  const playlists = useLibrary((s) => s.playlists);
  const favCount = useLibrary((s) => s.favorites.length);
  const active = (p: string) => (p === '/' ? route === '/' || route === '' : route === p || route.startsWith(p + '/'));
  return (
    <aside className="sidebar" aria-label="Sidebar">
      <a className="side-brand" href="#/">
        <img src="./icon-192.png" alt="" />
        <span>Hi360</span>
      </a>
      <nav aria-label="Main">
        {TABS.map((t) => (
          <a key={t.path} href={'#' + t.path} className={`side-link ${active(t.path) ? 'active' : ''}`}>
            <Icon name={t.icon} size={22} />
            <span>{t.label}</span>
          </a>
        ))}
      </nav>

      <div className="side-label">Your music</div>
      <a href="#/favorites" className={`side-link ${active('/favorites') ? 'active' : ''}`}>
        <Icon name="heart" size={22} />
        <span>Favorites</span>
        <small>{favCount}</small>
      </a>
      <button type="button" className="side-link" onClick={() => uiStore.set({ sheet: { kind: 'new-playlist' } })}>
        <Icon name="add" size={22} />
        <span>New playlist</span>
      </button>
      <div className="side-playlists">
        {playlists.map((p) => (
          <a key={p.id} href={'#' + playlistPath(p.id)} className={`side-link sub ${route === playlistPath(p.id) ? 'active' : ''}`}>
            <Icon name="queue" size={20} />
            <span>{p.name}</span>
          </a>
        ))}
      </div>

      <div className="spacer" />
      <a href="#/settings" className={`side-link ${active('/settings') ? 'active' : ''}`}>
        <Icon name="settings" size={22} />
        <span>Settings</span>
      </a>
    </aside>
  );
}
