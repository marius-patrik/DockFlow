/**
 * Music slice 15: global search + discovery (.agents/notes/plans/music-app.md).
 * Pure logic over the owned library + play history: typo-tolerant ranked
 * search across tracks/albums/artists/playlists, browse-home sections
 * (quick picks, jump back in, made for you, new in library), a local
 * recommendation engine with explanations, similar-artist exploration
 * and audio-feature neighbours from slice-11 analysis. No network, no
 * external service: everything derives from the account's own data.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface DiscoveryTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  composer: string;
  genre: string;
  year: number | null;
  format: string | null;
  source: string;
  residency: string;
  favourite: boolean;
  rating: number;
  bpm: number | null;
  musicalKey: string;
  energy: number | null;
  danceability: number | null;
  valence: number | null;
  loudnessLufs: number | null;
  artworkUrl: string | null;
  durationMs: number | null;
  createdAtMs: number;
}
export interface DiscoveryPlaylist {
  id: number;
  name: string;
  kind: string;
  trackIds: number[];
}
export interface DiscoveryPlay {
  trackId: number | null;
  title: string;
  artist: string;
  playedAtMs: number;
}
export const LOSSLESS = new Set(['flac', 'alac', 'wav', 'aiff', 'ape', 'wv', 'dsf', 'dff']);
export interface DiscoverySearchOptions {
  types?: Array<'track' | 'album' | 'artist' | 'playlist'> | undefined;
  genre?: string | undefined;
  yearFrom?: number | null | undefined;
  yearTo?: number | null | undefined;
  losslessOnly?: boolean | undefined;
  source?: string | undefined;
  limit?: number | undefined;
}
export interface DiscoverySearchResult {
  tracks: Array<{ track: DiscoveryTrack; score: number; matchedOn: string }>;
  albums: Array<{
    album: string;
    artist: string;
    trackCount: number;
    artworkUrl: string | null;
    score: number;
  }>;
  artists: Array<{ artist: string; trackCount: number; albumCount: number; score: number }>;
  playlists: Array<{ playlist: DiscoveryPlaylist; score: number }>;
  facets: {
    genres: string[];
    sources: string[];
    years: { min: number | null; max: number | null };
  };
}
export interface TasteProfile {
  artistPlays: Map<string, number>;
  genrePlays: Map<string, number>;
  albumPlays: Map<string, number>;
  playCounts: Map<number, number>;
  lastPlayedMs: Map<number, number>;
  featureCentroid: { bpm: number; energy: number; danceability: number; valence: number } | null;
  topArtists: Array<{ artist: string; plays: number }>;
}
export interface Recommendation {
  track: DiscoveryTrack;
  score: number;
  reasons: string[];
}
export interface HomeSections {
  quickPicks: DiscoveryTrack[];
  jumpBackIn: DiscoveryTrack[];
  madeForYou: Recommendation[];
  becauseYouListened: Array<{ artist: string; tracks: Recommendation[] }>;
  newInLibrary: DiscoveryTrack[];
}
