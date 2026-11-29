import { useState } from 'react';
import { albumKeyOf, artistLine, primaryArtistKey } from '../data/catalog';
import { albumPath, artistPath, navigate } from '../lib/router';
import { useIndex } from '../state/catalog';
import { downloadTrack, removeDownload, useDownloads } from '../state/downloads';
import { addToPlaylist, createPlaylist, toggleFavorite, useLibrary } from '../state/library';
import { addToQueue, playNext } from '../state/player';
import { closeSheet, toast, uiStore } from '../state/ui';
import { useStore } from '../lib/store';
import { Cover } from './Cover';
import { Icon, type IconName } from './Icon';

function SheetShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog">
        <div className="sheet-grab" />
        {children}
      </div>
    </div>
  );
}

function Action({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return (
    <button type="button" className="action" onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </button>
  );
}

function TrackMenu({ id }: { id: string }) {
  const index = useIndex();
  const fav = useLibrary((s) => s.favorites.includes(id));
  const downloaded = useDownloads((s) => !!s.items[id]);
  const track = index?.trackById.get(id);
  if (!track || !index) return null;
  const close = closeSheet;
  const albumKey = albumKeyOf(track);
  return (
    <SheetShell onClose={close}>
      <div className="sheet-head">
        <Cover url={track.coverUrl} thumb={track.coverThumbUrl} size={120} seed={track.album ?? track.title} className="sheet-cover" />
        <div>
          <div className="row-title">{track.title}</div>
          <div className="row-sub">{artistLine(track)}</div>
        </div>
      </div>
      <Action icon="play" label="Play next" onClick={() => { playNext(id); close(); }} />
      <Action icon="queue" label="Add to queue" onClick={() => { addToQueue(id); close(); }} />
      <Action
        icon={fav ? 'heart' : 'heartOutline'}
        label={fav ? 'Remove from favorites' : 'Add to favorites'}
        onClick={() => { toast(toggleFavorite(id) ? 'Added to favorites' : 'Removed from favorites'); close(); }}
      />
      <Action icon="playlistAdd" label="Add to playlist" onClick={() => uiStore.set({ sheet: { kind: 'playlist-pick', id } })} />
      {downloaded ? (
        <Action icon="trash" label="Remove download" onClick={() => { void removeDownload(id); close(); }} />
      ) : (
        <Action icon="download" label="Download for offline" onClick={() => { void downloadTrack(track); close(); }} />
      )}
      <Action icon="library" label="Go to album" onClick={() => { close(); navigate(albumPath(albumKey)); }} />
      <Action icon="note" label="Go to artist" onClick={() => { close(); navigate(artistPath(primaryArtistKey(track))); }} />
    </SheetShell>
  );
}

function PlaylistPicker({ id }: { id: string }) {
  const playlists = useLibrary((s) => s.playlists);
  return (
    <SheetShell onClose={closeSheet}>
      <h3 className="sheet-title">Add to playlist</h3>
      <Action icon="add" label="New playlist" onClick={() => uiStore.set({ sheet: { kind: 'new-playlist', pendingTrackId: id } })} />
      {playlists.map((p) => (
        <Action
          key={p.id}
          icon="queue"
          label={`${p.name} (${p.trackIds.length})`}
          onClick={() => {
            toast(addToPlaylist(p.id, id) ? `Added to ${p.name}` : 'Already in this playlist');
            closeSheet();
          }}
        />
      ))}
    </SheetShell>
  );
}

function NewPlaylist({ pendingTrackId }: { pendingTrackId?: string }) {
  const [name, setName] = useState('');
  const submit = () => {
    const p = createPlaylist(name, pendingTrackId);
    toast(pendingTrackId ? `Added to ${p.name}` : `Created ${p.name}`);
    closeSheet();
  };
  return (
    <SheetShell onClose={closeSheet}>
      <h3 className="sheet-title">New playlist</h3>
      <input
        className="text-input"
        autoFocus
        placeholder="Playlist name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
      />
      <div className="sheet-actions">
        <button type="button" className="btn ghost" onClick={closeSheet}>Cancel</button>
        <button type="button" className="btn primary" onClick={submit}>Create</button>
      </div>
    </SheetShell>
  );
}

export function SheetHost() {
  const sheet = useStore(uiStore, (s) => s.sheet);
  if (!sheet) return null;
  if (sheet.kind === 'track') return <TrackMenu id={sheet.id} />;
  if (sheet.kind === 'playlist-pick') return <PlaylistPicker id={sheet.id} />;
  return <NewPlaylist pendingTrackId={sheet.pendingTrackId} />;
}

export function Toast() {
  const msg = useStore(uiStore, (s) => s.toast);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}
