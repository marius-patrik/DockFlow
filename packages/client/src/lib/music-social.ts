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
