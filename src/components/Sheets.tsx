import { useState } from 'react';
import { albumKeyOf, artistLine, primaryArtistKey } from '../data/catalog';
import { albumPath, artistPath, navigate } from '../lib/router';
import { useIndex } from '../state/catalog';
import { addToPlaylist, createPlaylist, toggleFavorite, useLibrary } from '../state/library';
import { addToQueue, convertCurrent, playNext, setCurrentQuality, usePlayer } from '../state/player';
import { QUALITY_DETAIL, QUALITY_ORDER, canPlayQuality } from '../audio/quality';
import type { QualityPref } from '../types';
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

function Action({
  icon, label, sub, onClick, disabled, selected,
}: { icon?: IconName; label: string; sub?: string; onClick: () => void; disabled?: boolean; selected?: boolean }) {
  return (
    <button type="button" className={`action ${selected ? 'sel' : ''}`} onClick={onClick} disabled={disabled}>
      {icon ? <Icon name={icon} size={22} /> : <span className="action-gap" />}
      <span className="action-text">
        {label}
        {sub && <small>{sub}</small>}
      </span>
      {selected && <Icon name="check" size={20} />}
    </button>
  );
}

function TrackMenu({ id }: { id: string }) {
  const index = useIndex();
  const fav = useLibrary((s) => s.favorites.includes(id));
  const isCurrent = usePlayer((s) => s.currentId === id);
  const mode = usePlayer((s) => s.mode);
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
      {isCurrent && mode === 'audio' && (
        <Action icon="settings" label="Change audio quality" onClick={() => uiStore.set({ sheet: { kind: 'quality' } })} />
      )}
      {isCurrent && (
        <Action
          icon="video"
          label={mode === 'video' ? 'Convert to Audio' : 'Convert to Video'}
          sub={mode === 'audio' && !track.videoUrl ? 'No music video for this song' : undefined}
          disabled={mode === 'audio' && !track.videoUrl}
          onClick={() => { convertCurrent(); close(); }}
        />
      )}
      <Action icon="library" label="Go to album" onClick={() => { close(); navigate(albumPath(albumKey)); }} />
      <Action icon="note" label="Go to artist" onClick={() => { close(); navigate(artistPath(primaryArtistKey(track))); }} />
    </SheetShell>
  );
}

function QualitySheet() {
  const index = useIndex();
  const id = usePlayer((s) => s.currentId);
  const playing = usePlayer((s) => s.quality);
  const manual = usePlayer((s) => s.manualQuality);
  const track = id ? index?.trackById.get(id) : null;
  if (!track) return null;
  const pick = (pref: QualityPref) => { setCurrentQuality(pref); closeSheet(); };
  return (
    <SheetShell onClose={closeSheet}>
      <h3 className="sheet-title">Audio quality</h3>
      <p className="muted small sheet-note">For “{track.title}” only. The next song uses your Settings again.</p>
      <Action
        label="Auto"
        sub="Follows your Settings"
        selected={!manual}
        onClick={() => pick('auto')}
      />
      {[...QUALITY_ORDER].reverse().map((q) => {
        const has = !!track[q];
        const supported = canPlayQuality(q);
        const sub = !has ? 'Not available for this song' : !supported ? 'Not supported by this browser' : QUALITY_DETAIL[q].sub;
        return (
          <Action
            key={q}
            label={QUALITY_DETAIL[q].title}
            sub={sub}
            disabled={!has || !supported}
            selected={manual ? manual === q : false}
            onClick={() => pick(q)}
          />
        );
      })}
      {playing && <p className="muted small sheet-note">Now playing: {QUALITY_DETAIL[playing].sub}</p>}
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
  if (sheet.kind === 'quality') return <QualitySheet />;
  if (sheet.kind === 'playlist-pick') return <PlaylistPicker id={sheet.id} />;
  return <NewPlaylist pendingTrackId={sheet.pendingTrackId} />;
}

export function Toast() {
  const msg = useStore(uiStore, (s) => s.toast);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}
