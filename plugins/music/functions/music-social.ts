/**
 * Music slice 17: social & sharing pure logic (.agents/notes/plans/music-app.md).
 * Share-link build/parse with start-at timestamps, privacy settings,
 * share visibility decisions (revoked/expired/blocked), activity-feed
 * assembly respecting per-surface privacy, top-artist aggregation and
 * share-card SVG generation. No I/O: the server owns persistence and
 * rasterises the card; the panel renders the same shapes.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type ShareKind = 'track' | 'album' | 'playlist';

export type ShareVisibility = 'link' | 'public';

export interface SharedTrackSnapshot {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  genre: string;
  year: number | null;
}

export interface SocialPrivacy {
  profilePublic: boolean;
  showTopArtists: boolean;
  showRecentPlays: boolean;
  showPublicPlaylists: boolean;
  bio: string;
}

export const DEFAULT_SOCIAL_PRIVACY: SocialPrivacy = {
  profilePublic: false,
  showTopArtists: false,
  showRecentPlays: false,
  showPublicPlaylists: false,
  bio: '',
};

export type ShareAccess = 'ok' | 'revoked' | 'expired' | 'blocked' | 'private';

export interface TopArtist {
  artist: string;
  plays: number;
}

export interface ActivityEntry {
  kind: 'share' | 'play';
  userId: string;
  userName: string;
  title: string;
  artist: string;
  atMs: number;
  token: string | null;
  shareKind: ShareKind | null;
}
