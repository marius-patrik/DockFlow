/**
 * Music settings depth (slice 27): library roots, track column
 * defaults, autoplay-similar ranking and scan scheduling. Pure logic;
 * canonical storage is the `music.*` shell settings (per account),
 * server validation/scanning lives in `packages/server/src/music-settings-depth.ts`
 * and the existing `music.scanHostFolder`.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

function _safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (error) {
    ignoreCaughtError(
      'parse music settings depth json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}

// --- Library roots ---------------------------------------------------------

export interface LibraryRoot {
  path: string;
  enabled: boolean;
}

export const MAX_LIBRARY_ROOTS = 16;

export const INTERNAL_ROOTS = new Set(['data', '.git', '.postgres-data', 'node_modules']);

export const MUSIC_TRACK_COLUMNS = [
  'artist',
  'album',
  'duration',
  'residency',
  'format',
  'genre',
  'year',
  'bpm',
  'musicalKey',
  'rating',
] as const;

export type MusicTrackColumn = (typeof MUSIC_TRACK_COLUMNS)[number];

export interface TrackColumn {
  id: MusicTrackColumn;
  visible: boolean;
}

export interface TrackColumnSource {
  artist: string;
  album?: string | null | undefined;
  durationMs?: number | null | undefined;
  residency?: string | null | undefined;
  format?: string | null | undefined;
  genre?: string | null | undefined;
  year?: number | null | undefined;
  bpm?: number | null | undefined;
  musicalKey?: string | null | undefined;
  rating?: number | null | undefined;
}

export interface SimilarTrack {
  id: number;
  title: string;
  artist: string;
  album?: string | null;
  genre?: string | null;
  year?: number | null;
  bpm?: number | null;
  musicalKey?: string | null;
  energy?: number | null;
  valence?: number | null;
  danceability?: number | null;
  favourite?: boolean;
  rating?: number | null;
}
export { autoplayPlan } from '../../../packages/client/src/lib/autoplay-plan';
export { parseLibraryRoots } from '../../../packages/client/src/lib/parse-library-roots';
export { parseTrackColumns } from '../../../packages/client/src/lib/parse-track-columns';
export { scanDue } from '../../../packages/client/src/lib/scan-due';
export { trackColumnLine } from '../../../packages/client/src/lib/track-column-line';
