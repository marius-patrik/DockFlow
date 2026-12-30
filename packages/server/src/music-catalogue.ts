import { parseDiscogsResults } from '@dockflow/client/lib/music-catalogue-depth';
import { type ExplicitLabel, explicitLabel } from '@dockflow/client/lib/music-privacy';
import { discogsToken } from './music-catalogue-depth';
import { musicRemoteFetchJson } from './music-remote-fetch-json';

/** Catalogue search over MusicBrainz + Deezer + iTunes (.agents/plans/music-app.md §6.1).
 *  Hand-written REST clients, merged/deduped, diacritics-insensitive ranking. */

export interface CatalogueTrack {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  providers: string[];
  explicitness: ExplicitLabel;
  externalRefs: { provider: string; id: string; url: string }[];
  score: number;
}

export interface MbRecording {
  id: string;
  title: string;
  length?: number;
  isrcs?: string[];
  score?: number;
  'artist-credit'?: { name: string }[];
  releases?: { title: string; id: string }[];
}

export interface DeezerTrack {
  id: number;
  title: string;
  duration: number;
  isrc?: string;
  preview?: string;
  link: string;
  artist: { name: string };
  album: { title: string; cover_medium?: string };
}

export interface ItunesTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  trackExplicitness?: string;
}

export interface LyricsResult {
  plain: string | null;
  synced: string | null;
  source: string;
  trackName: string;
  artistName: string;
}
