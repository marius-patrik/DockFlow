/**
 * Music library health engine (slice 30, contract
 * .agents/notes/requirements/music-library-health.md): duplicate detection with a
 * scored keep-best pick, missing/corrupt classification, relink
 * suggestions, per-source usage against a quota, and the versioned
 * library backup format with a merge-restore plan. Pure — the server
 * supplies file states, this module decides.
 */

export interface HealthTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  residency: string;
  location: string | null;
  format: string | null;
  sizeBytes: number | null;
  source: string;
  favourite: boolean;
  rating: number;
  artworkUrl: string | null;
}
export const LOSSLESS_FORMATS = new Set([
  'flac',
  'alac',
  'wav',
  'aiff',
  'aif',
  'ape',
  'wv',
  'tta',
  'dsf',
  'dff',
  'shn',
]);
export interface DuplicateScore {
  trackId: number;
  score: number;
  reasons: string[];
}
export interface DuplicateGroup {
  key: string;
  reason: 'isrc' | 'metadata';
  trackIds: number[];
  keepBestId: number;
  scores: DuplicateScore[];
  reclaimableBytes: number;
}
export type TrackHealthState = 'ok' | 'missing' | 'corrupt' | 'remote' | 'client-unverified';
export interface TrackFileState {
  exists: boolean;
  sizeBytes: number | null;
  /** ffprobe outcome when a deep probe ran: true = audio stream found. */
  probeOk?: boolean | undefined;
  probeError?: string | undefined;
}
export interface TrackHealth {
  trackId: number;
  state: TrackHealthState;
  reasons: string[];
}
export interface RelinkCandidate {
  /** Object basename inside the store, or another track's location. */
  objectName: string;
  sizeBytes: number | null;
  durationMs?: number | null;
}
export interface RelinkSuggestion extends RelinkCandidate {
  score: number;
  reasons: string[];
}
export interface SourceUsage {
  source: string;
  residency: string;
  tracks: number;
  bytes: number;
}
export interface UsageReport {
  bySource: SourceUsage[];
  totalTracks: number;
  totalBytes: number;
  serverBytes: number;
  quotaBytes: number | null;
  quotaFraction: number | null;
  overQuota: boolean;
}
// ---- Backup format v1 -------------------------------------------------

export interface BackupTrack {
  key: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  residency: string;
  /** Content-hash object basename for server tracks, never a path. */
  objectName: string | null;
  format: string | null;
  sizeBytes: number | null;
  source: string;
  favourite: boolean;
  rating: number;
  artworkUrl: string | null;
  albumArtist: string;
  composer: string;
  genre: string;
  year: number | null;
  trackNo: number | null;
  discNo: number | null;
}
export interface BackupPlaylist {
  name: string;
  kind: string;
  trackKeys: string[];
  rules: unknown;
}
export interface LibraryBackup {
  format: 'dockflow-music-backup';
  version: 1;
  exportedAt: string;
  tracks: BackupTrack[];
  playlists: BackupPlaylist[];
}
export interface RestorePlan {
  create: BackupTrack[];
  /** backup key -> existing track id, for playlist remapping. */
  existingByKey: Record<string, number>;
  skipped: number;
}
