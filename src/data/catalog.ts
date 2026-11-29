import type { Album, AlbumKind, Artist, ArtistInfo, Genre, Track } from '../types';
import { normalize } from '../lib/format';

export const slug = (s: string): string => normalize(s);

export function splitNames(s: string | null | undefined): string[] {
  if (!s) return [];
  return s
    .split(/\s*(?:,|;|&|\/|\bfeat\.?\s|\bft\.?\s)\s*/i)
    .map((x) => x.trim())
    .filter(Boolean);
}

function splitGenres(s: string | null | undefined): string[] {
  if (!s) return [];
  return s
    .split(/\s*(?:,|;|\/)\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function albumKeyOf(t: Track): string {
  const who = slug(t.albumArtist || t.artist || 'unknown');
  return t.album ? `${who}::${slug(t.album)}` : `${who}::${slug(t.title)}#single`;
}

export function dateValue(s: string | null): number {
  if (!s) return 0;
  const v = Date.parse(s);
  return isNaN(v) ? 0 : v;
}

function kindFor(count: number): AlbumKind {
  if (count <= 3) return 'single';
  if (count <= 6) return 'ep';
  return 'album';
}

interface SearchRow {
  title: string;
  artist: string;
  album: string;
  all: string;
}

export interface Index {
  tracks: Track[];
  trackById: Map<string, Track>;
  albums: Album[];
  albumByKey: Map<string, Album>;
  albumKeyByTrack: Map<string, string>;
  artists: Artist[];
  artistByKey: Map<string, Artist>;
  genres: Genre[];
  newestAlbums: Album[];
  videos: Track[];
  rows: Map<string, SearchRow>;
}

export function primaryArtistKey(t: Track): string {
  return slug(t.artist || t.albumArtist || 'unknown');
}

export function buildIndex(tracksIn: Track[], artistInfos: ArtistInfo[]): Index {
  const tracks = tracksIn.slice();
  const trackById = new Map<string, Track>();
  for (const t of tracks) trackById.set(t.id, t);

  // ---- albums ----
  const groups = new Map<string, Track[]>();
  const albumKeyByTrack = new Map<string, string>();
  for (const t of tracks) {
    const key = albumKeyOf(t);
    albumKeyByTrack.set(t.id, key);
    const g = groups.get(key);
    if (g) g.push(t);
    else groups.set(key, [t]);
  }
  const albums: Album[] = [];
  const albumByKey = new Map<string, Album>();
  groups.forEach((list, key) => {
    list.sort(
      (a, b) =>
        (a.discNo ?? 1) - (b.discNo ?? 1) ||
        (a.trackNo ?? 9999) - (b.trackNo ?? 9999) ||
        a.title.localeCompare(b.title),
    );
    const first = list[0];
    const withCover = list.find((t) => t.coverUrl) ?? first;
    const years = list.map((t) => t.year).filter((y): y is number => y != null);
    const albumArtist = first.albumArtist || first.artist || 'Unknown artist';
    const album: Album = {
      key,
      title: first.album || first.title,
      albumArtist,
      artistKey: slug(albumArtist),
      coverUrl: withCover.coverUrl,
      coverThumbUrl: withCover.coverThumbUrl,
      year: years.length ? Math.min(...years) : null,
      genre: first.genre,
      trackIds: list.map((t) => t.id),
      durationSec: list.reduce((n, t) => n + (t.durationSec ?? 0), 0),
      dateAdded: Math.max(...list.map((t) => dateValue(t.dateAdded))),
      kind: kindFor(list.length),
    };
    albums.push(album);
    albumByKey.set(key, album);
  });
  const newestAlbums = albums.slice().sort((a, b) => b.dateAdded - a.dateAdded || (b.year ?? 0) - (a.year ?? 0));

  // ---- artists ----
  const infoByKey = new Map<string, ArtistInfo>();
  for (const a of artistInfos) infoByKey.set(slug(a.name), a);
  const artistByKey = new Map<string, Artist>();
  const ensure = (name: string): Artist => {
    const key = slug(name);
    let a = artistByKey.get(key);
    if (!a) {
      const info = infoByKey.get(key);
      a = {
        key,
        name: info?.name || name,
        imageUrl: info?.imageUrl ?? null,
        bio: info?.bio ?? null,
        ownTrackIds: [],
        featuredTrackIds: [],
        albumKeys: [],
        appearsOnKeys: [],
      };
      artistByKey.set(key, a);
    }
    return a;
  };
  for (const t of tracks) {
    if (t.artist) ensure(t.artist).ownTrackIds.push(t.id);
    if (t.albumArtist) ensure(t.albumArtist);
    for (const n of splitNames(t.featuredArtists)) {
      const a = ensure(n);
      if (!a.featuredTrackIds.includes(t.id)) a.featuredTrackIds.push(t.id);
    }
  }
  for (const al of albums) {
    const owner = ensure(al.albumArtist);
    if (!owner.albumKeys.includes(al.key)) owner.albumKeys.push(al.key);
  }
  for (const al of albums) {
    for (const id of al.trackIds) {
      const t = trackById.get(id)!;
      const names = [t.artist, ...splitNames(t.featuredArtists)].filter((x): x is string => !!x);
      for (const n of names) {
        const a = artistByKey.get(slug(n));
        if (a && !a.albumKeys.includes(al.key) && !a.appearsOnKeys.includes(al.key)) a.appearsOnKeys.push(al.key);
      }
    }
  }
  const artists = Array.from(artistByKey.values())
    .filter((a) => a.ownTrackIds.length + a.featuredTrackIds.length + a.albumKeys.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  // ---- genres ----
  const genreMap = new Map<string, Genre>();
  for (const t of tracks) {
    for (const g of splitGenres(t.genre)) {
      const key = slug(g);
      let e = genreMap.get(key);
      if (!e) {
        e = { key, name: g, trackIds: [] };
        genreMap.set(key, e);
      }
      e.trackIds.push(t.id);
    }
  }
  const genres = Array.from(genreMap.values()).sort((a, b) => b.trackIds.length - a.trackIds.length || a.name.localeCompare(b.name));

  // ---- search rows ----
  const rows = new Map<string, SearchRow>();
  for (const t of tracks) {
    const title = normalize(t.title);
    const artist = normalize([t.artist, t.featuredArtists].filter(Boolean).join(' '));
    const album = normalize(t.album);
    rows.set(t.id, { title, artist, album, all: `${title} ${artist} ${album} ${normalize(t.genre)}` });
  }

  return {
    tracks,
    trackById,
    albums,
    albumByKey,
    albumKeyByTrack,
    artists,
    artistByKey,
    genres,
    newestAlbums,
    videos: tracks.filter((t) => !!t.videoUrl),
    rows,
  };
}

export interface SearchResult {
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
}

export function search(index: Index, query: string, limit = 25): SearchResult {
  const q = normalize(query);
  if (!q) return { tracks: [], albums: [], artists: [] };
  const tokens = q.split(' ');
  const scored: { t: Track; s: number }[] = [];
  index.tracks.forEach((t) => {
    const r = index.rows.get(t.id)!;
    if (!tokens.every((tok) => r.all.includes(tok))) return;
    let s = 10;
    if (r.title === q) s = 120;
    else if (r.title.startsWith(q)) s = 100;
    else if (r.title.includes(q)) s = 70;
    else if (r.artist.includes(q)) s = 50;
    else if (r.album.includes(q)) s = 35;
    scored.push({ t, s });
  });
  scored.sort((a, b) => b.s - a.s || a.t.title.localeCompare(b.t.title));
  const albums = index.albums
    .filter((a) => {
      const hay = normalize(a.title + ' ' + a.albumArtist);
      return tokens.every((tok) => hay.includes(tok));
    })
    .slice(0, 12);
  const artists = index.artists
    .filter((a) => {
      const hay = normalize(a.name);
      return tokens.every((tok) => hay.includes(tok));
    })
    .slice(0, 12);
  return { tracks: scored.slice(0, limit).map((x) => x.t), albums, artists };
}

/** Top songs: sheet `Top Rank` first, then local play counts, then newest. */
export function topSongs(index: Index, artist: Artist, plays: Record<string, number>, limit = 10): Track[] {
  const ids = Array.from(new Set([...artist.ownTrackIds, ...artist.featuredTrackIds]));
  const list = ids.map((id) => index.trackById.get(id)!).filter(Boolean);
  list.sort((a, b) => {
    const ra = a.topRank ?? Infinity;
    const rb = b.topRank ?? Infinity;
    if (ra !== rb) return ra - rb;
    const pa = plays[a.id] ?? 0;
    const pb = plays[b.id] ?? 0;
    if (pa !== pb) return pb - pa;
    return dateValue(b.dateAdded) - dateValue(a.dateAdded) || a.title.localeCompare(b.title);
  });
  return list.slice(0, limit);
}

export function artistLine(t: Track): string {
  const base = t.artist || t.albumArtist || 'Unknown artist';
  return t.featuredArtists ? `${base}, ${t.featuredArtists}` : base;
}
