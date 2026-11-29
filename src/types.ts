export type Quality = 'aac96' | 'aac256' | 'flac16' | 'flac24';
export type QualityPref = 'auto' | Quality;

export interface Track {
  id: string;
  title: string;
  artist: string | null;
  featuredArtists: string | null;
  album: string | null;
  albumArtist: string | null;
  coverUrl: string | null;
  coverThumbUrl: string | null;
  trackNo: number | null;
  discNo: number | null;
  year: number | null;
  genre: string | null;
  durationSec: number | null;
  aac96: string | null;
  aac256: string | null;
  flac16: string | null;
  flac24: string | null;
  videoUrl: string | null;
  dateAdded: string | null;
  topRank: number | null;
}

export interface ArtistInfo {
  name: string;
  imageUrl: string | null;
  bio: string | null;
}

export interface CatalogResponse {
  ok: boolean;
  version?: string;
  unchanged?: boolean;
  generatedAt?: string;
  counts?: { tracks: number; artists: number };
  warnings?: string[];
  tracks?: Track[];
  artists?: ArtistInfo[];
  error?: string;
}

export type AlbumKind = 'album' | 'ep' | 'single';

export interface Album {
  key: string;
  title: string;
  albumArtist: string;
  artistKey: string;
  coverUrl: string | null;
  coverThumbUrl: string | null;
  year: number | null;
  genre: string | null;
  trackIds: string[];
  durationSec: number;
  dateAdded: number;
  kind: AlbumKind;
}

export interface Artist {
  key: string;
  name: string;
  imageUrl: string | null;
  bio: string | null;
  ownTrackIds: string[]; // tracks where this artist is the primary artist
  featuredTrackIds: string[]; // tracks they appear on
  albumKeys: string[]; // albums/singles they own
  appearsOnKeys: string[]; // albums where they only feature
}

export interface Genre {
  key: string;
  name: string;
  trackIds: string[];
}
