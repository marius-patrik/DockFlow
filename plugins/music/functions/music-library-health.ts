import { foldDiacritics } from '@dockflow/lib/music-accessibility';

/**
 * Music library health engine (slice 30, contract
 * .agents/requirements/music-library-health.md): duplicate detection with a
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

export function isLosslessFormat(format: string | null): boolean {
  return format != null && LOSSLESS_FORMATS.has(format.toLowerCase());
}

/** ISRCs compare without punctuation/case: `cz-a01-23-00001` = `CZA012300001`. */
export function normalizeIsrc(isrc: string | null | undefined): string {
  return (isrc ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
}

function foldKey(value: string): string {
  return foldDiacritics(value)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Identity key for restore dedupe: ISRC, else folded artist/title. */
export function trackIdentityKey(track: {
  title: string;
  artist: string;
  isrc?: string | null;
}): string {
  const isrc = normalizeIsrc(track.isrc);
  if (isrc) return `isrc:${isrc}`;
  return `meta:${foldKey(track.artist)}|${foldKey(track.title)}`;
}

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

function scoreTrack(track: HealthTrack): DuplicateScore {
  let score = 0;
  const reasons: string[] = [];
  if (track.residency === 'server') {
    score += 40;
    reasons.push('server copy');
  } else if (track.residency === 'client') {
    score += 20;
    reasons.push('client-device copy');
  }
  if (isLosslessFormat(track.format)) {
    score += 30;
    reasons.push(`lossless ${track.format}`);
  }
  if (track.sizeBytes && track.durationMs) {
    // Bytes per second ~ bitrate: 320 kbps ≈ 40 kB/s caps the bonus.
    const kbps = ((track.sizeBytes / (track.durationMs / 1000)) * 8) / 1000;
    const bonus = Math.min(20, Math.round(kbps / 64));
    score += bonus;
    if (bonus > 0) reasons.push(`~${Math.round(kbps)} kbps`);
  } else if (track.sizeBytes) {
    score += Math.min(10, Math.round(track.sizeBytes / 5_000_000));
  }
  const completeness = [track.album, track.artist, track.artworkUrl].filter(Boolean).length;
  score += completeness * 2;
  if (track.favourite) {
    score += 5;
    reasons.push('favourite');
  }
  score += Math.min(5, Math.max(0, track.rating));
  return { trackId: track.id, score, reasons };
}

/**
 * Groups recordings that are the same track. ISRC groups first; the
 * rest cluster by folded artist + title with durations within 2 s
 * (unknown durations cluster only within the same album).
 */
export function duplicateGroups(tracks: HealthTrack[]): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const claimed = new Set<number>();

  const pushGroup = (key: string, reason: 'isrc' | 'metadata', members: HealthTrack[]) => {
    if (members.length < 2) return;
    const scores = members
      .map(scoreTrack)
      .sort((a, b) => b.score - a.score || a.trackId - b.trackId);
    const keepBestId = scores[0]?.trackId ?? members[0]?.id ?? 0;
    for (const member of members) claimed.add(member.id);
    groups.push({
      key,
      reason,
      trackIds: members.map((member) => member.id),
      keepBestId,
      scores,
      reclaimableBytes: members
        .filter((member) => member.id !== keepBestId)
        .reduce((sum, member) => sum + (member.sizeBytes ?? 0), 0),
    });
  };

  const byIsrc = new Map<string, HealthTrack[]>();
  for (const track of tracks) {
    const isrc = normalizeIsrc(track.isrc);
    if (!isrc) continue;
    byIsrc.set(isrc, [...(byIsrc.get(isrc) ?? []), track]);
  }
  for (const [isrc, members] of byIsrc) pushGroup(`isrc:${isrc}`, 'isrc', members);

  const byMeta = new Map<string, HealthTrack[]>();
  for (const track of tracks) {
    if (claimed.has(track.id)) continue;
    const key = `${foldKey(track.artist)}|${foldKey(track.title)}`;
    if (key === '|') continue;
    byMeta.set(key, [...(byMeta.get(key) ?? []), track]);
  }
  for (const [key, members] of byMeta) {
    if (members.length < 2) continue;
    // Unknown durations cluster only within the same album.
    const unknownByAlbum = new Map<string, HealthTrack[]>();
    for (const track of members) {
      if (track.durationMs != null || !track.album) continue;
      const albumKey = foldKey(track.album);
      unknownByAlbum.set(albumKey, [...(unknownByAlbum.get(albumKey) ?? []), track]);
    }
    for (const cluster of unknownByAlbum.values()) pushGroup(`meta:${key}`, 'metadata', cluster);
    // Cluster known durations by proximity to the cluster head.
    const sorted = members
      .filter((track) => track.durationMs != null)
      .sort((a, b) => (a.durationMs ?? 0) - (b.durationMs ?? 0));
    let cluster: HealthTrack[] = [];
    const flush = () => {
      pushGroup(`meta:${key}`, 'metadata', cluster);
      cluster = [];
    };
    for (const track of sorted) {
      const head = cluster[0];
      if (!head) {
        cluster = [track];
        continue;
      }
      const close = Math.abs((track.durationMs ?? 0) - (head.durationMs ?? 0)) <= 2000;
      if (close) cluster.push(track);
      else {
        flush();
        cluster = [track];
      }
    }
    flush();
  }

  return groups.sort((a, b) => b.reclaimableBytes - a.reclaimableBytes);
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

export function classifyTrackHealth(track: HealthTrack, file: TrackFileState): TrackHealth {
  if (track.residency === 'remote') {
    return { trackId: track.id, state: 'remote', reasons: ['no local file'] };
  }
  if (track.residency === 'client') {
    return {
      trackId: track.id,
      state: 'client-unverified',
      reasons: ['file lives on the client device'],
    };
  }
  if (!track.location || !file.exists) {
    return { trackId: track.id, state: 'missing', reasons: ['server object not found'] };
  }
  const reasons: string[] = [];
  if (file.sizeBytes === 0) reasons.push('zero-byte file');
  if (file.probeOk === false) reasons.push(file.probeError ?? 'ffprobe found no audio stream');
  if (reasons.length > 0) return { trackId: track.id, state: 'corrupt', reasons };
  return { trackId: track.id, state: 'ok', reasons: [] };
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

/** Ranks candidate files for a missing track; score 0 candidates drop out. */
export function relinkSuggestions(
  track: HealthTrack,
  candidates: RelinkCandidate[],
): RelinkSuggestion[] {
  const title = foldKey(track.title);
  const artist = foldKey(track.artist);
  return candidates
    .map((candidate) => {
      const name = foldKey(candidate.objectName.replace(/\.[a-z0-9]+$/i, ''));
      let score = 0;
      const reasons: string[] = [];
      if (title && name.includes(title)) {
        score += 50;
        reasons.push('filename contains title');
      }
      if (artist && name.includes(artist)) {
        score += 30;
        reasons.push('filename contains artist');
      }
      if (track.sizeBytes && candidate.sizeBytes === track.sizeBytes) {
        score += 40;
        reasons.push('exact size match');
      }
      if (
        track.durationMs &&
        candidate.durationMs &&
        Math.abs(candidate.durationMs - track.durationMs) <= 2000
      ) {
        score += 30;
        reasons.push('duration match');
      }
      return { ...candidate, score, reasons };
    })
    .filter((suggestion) => suggestion.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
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

export function sourceUsage(tracks: HealthTrack[], quotaBytes?: number | null): UsageReport {
  const byKey = new Map<string, SourceUsage>();
  let totalBytes = 0;
  let serverBytes = 0;
  for (const track of tracks) {
    const key = `${track.source}|${track.residency}`;
    const entry = byKey.get(key) ?? {
      source: track.source,
      residency: track.residency,
      tracks: 0,
      bytes: 0,
    };
    entry.tracks += 1;
    entry.bytes += track.sizeBytes ?? 0;
    byKey.set(key, entry);
    totalBytes += track.sizeBytes ?? 0;
    if (track.residency === 'server') serverBytes += track.sizeBytes ?? 0;
  }
  const quota = quotaBytes && quotaBytes > 0 ? quotaBytes : null;
  return {
    bySource: [...byKey.values()].sort((a, b) => b.bytes - a.bytes),
    totalTracks: tracks.length,
    totalBytes,
    serverBytes,
    quotaBytes: quota,
    quotaFraction: quota ? serverBytes / quota : null,
    overQuota: quota != null && serverBytes > quota,
  };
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

export function objectBasename(location: string | null): string | null {
  if (!location) return null;
  const base = location.split(/[\\/]/).pop() ?? '';
  return base || null;
}

export function buildLibraryBackup(
  tracks: Array<HealthTrack & Partial<BackupTrack>>,
  playlists: Array<{ name: string; kind: string; trackIds: number[]; rules: unknown }>,
  exportedAt: string,
): LibraryBackup {
  const keyById = new Map<number, string>();
  const backupTracks: BackupTrack[] = tracks.map((track, index) => {
    // Suffix keeps duplicate recordings distinct inside one backup.
    const key = `${trackIdentityKey(track)}#${index}`;
    keyById.set(track.id, key);
    return {
      key,
      title: track.title,
      artist: track.artist,
      album: track.album,
      durationMs: track.durationMs,
      isrc: track.isrc,
      residency: track.residency,
      objectName: track.residency === 'server' ? objectBasename(track.location) : null,
      format: track.format,
      sizeBytes: track.sizeBytes,
      source: track.source,
      favourite: track.favourite,
      rating: track.rating,
      artworkUrl: track.artworkUrl?.startsWith('/api/') ? null : (track.artworkUrl ?? null),
      albumArtist: track.albumArtist ?? '',
      composer: track.composer ?? '',
      genre: track.genre ?? '',
      year: track.year ?? null,
      trackNo: track.trackNo ?? null,
      discNo: track.discNo ?? null,
    };
  });
  return {
    format: 'dockflow-music-backup',
    version: 1,
    exportedAt,
    tracks: backupTracks,
    playlists: playlists.map((playlist) => ({
      name: playlist.name,
      kind: playlist.kind,
      trackKeys: playlist.trackIds
        .map((id) => keyById.get(id))
        .filter((key): key is string => Boolean(key)),
      rules: playlist.rules ?? null,
    })),
  };
}

function boundedString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function nullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Junk-validates an uploaded backup; throws plainly on wrong format. */
export function parseLibraryBackup(value: unknown): LibraryBackup {
  const raw = value as Partial<LibraryBackup> | null;
  if (!raw || typeof raw !== 'object') throw new Error('Backup is not a JSON object');
  if (raw.format !== 'dockflow-music-backup') throw new Error('Not a Dockflow music backup');
  if (raw.version !== 1) throw new Error(`Unsupported backup version ${String(raw.version)}`);
  const rawTracks = Array.isArray(raw.tracks) ? raw.tracks.slice(0, 20_000) : [];
  const tracks: BackupTrack[] = rawTracks.map((entry, index) => {
    const track = (entry ?? {}) as Partial<BackupTrack>;
    const title = boundedString(track.title, 500) || 'Untitled';
    const artist = boundedString(track.artist, 500);
    const objectName = boundedString(track.objectName, 300);
    return {
      key: boundedString(track.key, 600) || `${trackIdentityKey({ title, artist })}#${index}`,
      title,
      artist,
      album: boundedString(track.album, 500),
      durationMs: nullableNumber(track.durationMs),
      isrc: boundedString(track.isrc, 40) || null,
      residency: boundedString(track.residency, 20) || 'remote',
      // Basename only — a backup never carries a filesystem path.
      objectName: objectName ? objectBasename(objectName) : null,
      format: boundedString(track.format, 20) || null,
      sizeBytes: nullableNumber(track.sizeBytes),
      source: boundedString(track.source, 60) || 'backup-restore',
      favourite: track.favourite === true,
      rating: Math.max(0, Math.min(5, nullableNumber(track.rating) ?? 0)),
      artworkUrl: boundedString(track.artworkUrl, 2000) || null,
      albumArtist: boundedString(track.albumArtist, 500),
      composer: boundedString(track.composer, 500),
      genre: boundedString(track.genre, 200),
      year: nullableNumber(track.year),
      trackNo: nullableNumber(track.trackNo),
      discNo: nullableNumber(track.discNo),
    };
  });
  const rawPlaylists = Array.isArray(raw.playlists) ? raw.playlists.slice(0, 1000) : [];
  const playlists: BackupPlaylist[] = rawPlaylists.map((entry) => {
    const playlist = (entry ?? {}) as Partial<BackupPlaylist>;
    return {
      name: boundedString(playlist.name, 300) || 'Restored playlist',
      kind: playlist.kind === 'smart' ? 'smart' : 'manual',
      trackKeys: Array.isArray(playlist.trackKeys)
        ? playlist.trackKeys.filter((key): key is string => typeof key === 'string').slice(0, 5000)
        : [],
      rules: playlist.rules ?? null,
    };
  });
  return {
    format: 'dockflow-music-backup',
    version: 1,
    exportedAt: boundedString(raw.exportedAt, 60),
    tracks,
    playlists,
  };
}

export interface RestorePlan {
  create: BackupTrack[];
  /** backup key -> existing track id, for playlist remapping. */
  existingByKey: Record<string, number>;
  skipped: number;
}

/**
 * Merge-restore plan: a backup track is skipped when the library
 * already holds the same recording (ISRC, else folded artist/title
 * with duration within 2 s when both are known).
 */
export function restorePlan(backup: LibraryBackup, existing: HealthTrack[]): RestorePlan {
  const create: BackupTrack[] = [];
  const existingByKey: Record<string, number> = {};
  let skipped = 0;
  for (const track of backup.tracks) {
    const identity = trackIdentityKey(track);
    const match = existing.find((candidate) => {
      if (trackIdentityKey(candidate) !== identity) return false;
      if (identity.startsWith('isrc:')) return true;
      if (track.durationMs == null || candidate.durationMs == null) return true;
      return Math.abs(track.durationMs - candidate.durationMs) <= 2000;
    });
    if (match) {
      existingByKey[track.key] = match.id;
      skipped += 1;
    } else {
      create.push(track);
    }
  }
  return { create, existingByKey, skipped };
}
