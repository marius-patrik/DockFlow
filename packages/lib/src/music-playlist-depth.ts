/**
 * Music slice 37: playlist depth (.agents/plans/music-playlist-depth.md).
 * Pure logic: playlist details model (description, cover, folders,
 * pin, visibility, trash, collaborators, version history, activity),
 * playlist page stats + collage, enhance suggestions, playlist radio,
 * multi-select remove/move, add-selection expansion, sort undo,
 * trash state, version diffs and collaborator access.
 */

import type { ExportableTrack, PlaylistSortField } from '@dockflow/lib/music/music-playlist-tools';
import { normalizeForMatch } from '@dockflow/lib/normalize-for-match';
import { playlistStats } from '@dockflow/lib/playlist-stats';
import { sortPlaylistTracks } from '@dockflow/lib/sort-playlist-tracks';

export type PlaylistVisibility = 'private' | 'public';
export type CollaboratorRole = 'editor' | 'viewer';

export interface PlaylistCollaborator {
  userId: string;
  name: string;
  role: CollaboratorRole;
  addedAt: string;
}

export interface PlaylistVersion {
  at: string;
  action: string;
  actorId: string;
  name: string;
  trackIds: number[];
}

export interface PlaylistActivity {
  at: string;
  actorId: string;
  action: string;
  detail: string;
}

export interface PlaylistDetails {
  description: string;
  coverUrl: string | null;
  folder: string;
  pinned: boolean;
  visibility: PlaylistVisibility;
  deletedAt: string | null;
  collaborators: PlaylistCollaborator[];
  history: PlaylistVersion[];
  activity: PlaylistActivity[];
}

export const emptyPlaylistDetails: PlaylistDetails = {
  description: '',
  coverUrl: null,
  folder: '',
  pinned: false,
  visibility: 'private',
  deletedAt: null,
  collaborators: [],
  history: [],
  activity: [],
};

export const HISTORY_CAP = 50;
export const ACTIVITY_CAP = 100;
export const TRASH_RETENTION_DAYS = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, cap: number): string {
  return typeof value === 'string' ? value.slice(0, cap) : '';
}

function isoOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function trackIdList(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0)
    .slice(0, 5000);
}

/** Nested folder path: `Rock / Slovak ` -> `Rock/Slovak`, capped depth. */
export function normalizeFolderPath(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .split('/')
    .map((segment) => segment.trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 6)
    .join('/');
}

export function normalizeCoverUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  if (/^https?:\/\//i.test(url) && url.length <= 2048) return url;
  if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(url) && url.length <= 2_000_000) {
    return url;
  }
  return null;
}

/** Junk-repair stored details; old rows (null/{}) parse to defaults. */
export function normalizePlaylistDetails(value: unknown): PlaylistDetails {
  if (!isRecord(value)) return { ...emptyPlaylistDetails };
  const collaborators: PlaylistCollaborator[] = [];
  if (Array.isArray(value.collaborators)) {
    const seen = new Set<string>();
    for (const entry of value.collaborators) {
      if (!isRecord(entry)) continue;
      const userId = text(entry.userId, 200);
      if (!userId || seen.has(userId)) continue;
      seen.add(userId);
      collaborators.push({
        userId,
        name: text(entry.name, 200) || userId,
        role: entry.role === 'viewer' ? 'viewer' : 'editor',
        addedAt: isoOrNull(entry.addedAt) ?? new Date(0).toISOString(),
      });
      if (collaborators.length >= 50) break;
    }
  }
  const history: PlaylistVersion[] = [];
  if (Array.isArray(value.history)) {
    for (const entry of value.history) {
      if (!isRecord(entry)) continue;
      const at = isoOrNull(entry.at);
      if (!at) continue;
      history.push({
        at,
        action: text(entry.action, 80) || 'updated',
        actorId: text(entry.actorId, 200),
        name: text(entry.name, 200),
        trackIds: trackIdList(entry.trackIds),
      });
    }
  }
  const activity: PlaylistActivity[] = [];
  if (Array.isArray(value.activity)) {
    for (const entry of value.activity) {
      if (!isRecord(entry)) continue;
      const at = isoOrNull(entry.at);
      if (!at) continue;
      activity.push({
        at,
        actorId: text(entry.actorId, 200),
        action: text(entry.action, 80) || 'updated',
        detail: text(entry.detail, 300),
      });
    }
  }
  return {
    description: text(value.description, 2000),
    coverUrl: normalizeCoverUrl(value.coverUrl),
    folder: normalizeFolderPath(value.folder),
    pinned: value.pinned === true,
    visibility: value.visibility === 'public' ? 'public' : 'private',
    deletedAt: isoOrNull(value.deletedAt),
    collaborators,
    history: history.slice(-HISTORY_CAP),
    activity: activity.slice(-ACTIVITY_CAP),
  };
}

/** Append a version snapshot + activity entry (capped, newest last). */
export function recordPlaylistChange(
  details: PlaylistDetails,
  change: {
    at: string;
    action: string;
    actorId: string;
    name: string;
    trackIds: number[];
    detail?: string | undefined;
  },
): PlaylistDetails {
  return {
    ...details,
    history: [
      ...details.history,
      {
        at: change.at,
        action: change.action,
        actorId: change.actorId,
        name: change.name,
        trackIds: [...change.trackIds],
      },
    ].slice(-HISTORY_CAP),
    activity: [
      ...details.activity,
      {
        at: change.at,
        actorId: change.actorId,
        action: change.action,
        detail: change.detail ?? '',
      },
    ].slice(-ACTIVITY_CAP),
  };
}

export type PlaylistAccess = 'owner' | 'editor' | 'viewer' | 'none';

export function playlistAccess(
  details: PlaylistDetails,
  ownerId: string,
  userId: string,
): PlaylistAccess {
  if (userId === ownerId) return 'owner';
  const collaborator = details.collaborators.find((entry) => entry.userId === userId);
  return collaborator ? collaborator.role : 'none';
}

export interface PlaylistFolderNode {
  name: string;
  path: string;
  playlistIds: number[];
  children: PlaylistFolderNode[];
}

/** Nested folder tree over playlists; root playlists have folder ''. */
export function playlistFolderTree(playlists: Array<{ id: number; details: PlaylistDetails }>): {
  rootIds: number[];
  folders: PlaylistFolderNode[];
} {
  const rootIds: number[] = [];
  const folders: PlaylistFolderNode[] = [];
  const byPath = new Map<string, PlaylistFolderNode>();
  const ensure = (path: string): PlaylistFolderNode => {
    const existing = byPath.get(path);
    if (existing) return existing;
    const segments = path.split('/');
    const node: PlaylistFolderNode = {
      name: segments[segments.length - 1] ?? path,
      path,
      playlistIds: [],
      children: [],
    };
    byPath.set(path, node);
    if (segments.length > 1) ensure(segments.slice(0, -1).join('/')).children.push(node);
    else folders.push(node);
    return node;
  };
  for (const playlist of playlists) {
    if (!playlist.details.folder) rootIds.push(playlist.id);
    else ensure(playlist.details.folder).playlistIds.push(playlist.id);
  }
  const sortNodes = (nodes: PlaylistFolderNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    for (const node of nodes) sortNodes(node.children);
  };
  sortNodes(folders);
  return { rootIds, folders };
}

/** Pinned first, then name; trashed excluded by callers. */
export function sortPlaylistsForSidebar<T extends { name: string; details: PlaylistDetails }>(
  playlists: T[],
): T[] {
  return [...playlists].sort(
    (a, b) => Number(b.details.pinned) - Number(a.details.pinned) || a.name.localeCompare(b.name),
  );
}

export interface PlaylistPage {
  coverUrl: string | null;
  collageUrls: string[];
  description: string;
  folder: string;
  pinned: boolean;
  visibility: PlaylistVisibility;
  collaborators: PlaylistCollaborator[];
  stats: ReturnType<typeof playlistStats> & {
    artistCount: number;
    albumCount: number;
    genres: string[];
    decades: number[];
  };
}

export function playlistPage(details: PlaylistDetails, tracks: ExportableTrack[]): PlaylistPage {
  const stats = playlistStats(tracks);
  const artists = new Set<string>();
  const albums = new Set<string>();
  const genres = new Set<string>();
  const decades = new Set<number>();
  for (const track of tracks) {
    if (track.artist) artists.add(normalizeForMatch(track.artist));
    if (track.album) albums.add(normalizeForMatch(`${track.artist} ${track.album}`));
    if (track.genre) genres.add(track.genre);
    if (track.year) decades.add(Math.floor(track.year / 10) * 10);
  }
  return {
    coverUrl: details.coverUrl,
    collageUrls: details.coverUrl ? [details.coverUrl] : stats.artworkUrls,
    description: details.description,
    folder: details.folder,
    pinned: details.pinned,
    visibility: details.visibility,
    collaborators: details.collaborators,
    stats: {
      ...stats,
      artistCount: artists.size,
      albumCount: albums.size,
      genres: [...genres].sort(),
      decades: [...decades].sort((a, b) => a - b),
    },
  };
}

export interface EnhanceSuggestion {
  trackId: number;
  score: number;
  reasons: string[];
}

/**
 * Enhance: suggest library tracks not already in the playlist, scored
 * by shared artist/genre/album with the playlist plus rating/favourite.
 */
export function enhanceSuggestions(
  library: Array<ExportableTrack & { favourite?: boolean }>,
  playlistTrackIds: number[],
  limit = 20,
): EnhanceSuggestion[] {
  const inPlaylist = new Set(playlistTrackIds);
  const seed = library.filter((track) => inPlaylist.has(track.id));
  const artists = new Set(seed.map((track) => normalizeForMatch(track.artist)).filter(Boolean));
  const genres = new Set(seed.map((track) => normalizeForMatch(track.genre ?? '')).filter(Boolean));
  const albums = new Set(seed.map((track) => normalizeForMatch(track.album)).filter(Boolean));
  const suggestions: EnhanceSuggestion[] = [];
  for (const track of library) {
    if (inPlaylist.has(track.id)) continue;
    let score = 0;
    const reasons: string[] = [];
    if (artists.has(normalizeForMatch(track.artist))) {
      score += 4;
      reasons.push(`same artist (${track.artist})`);
    }
    if (track.genre && genres.has(normalizeForMatch(track.genre))) {
      score += 2;
      reasons.push(`same genre (${track.genre})`);
    }
    if (albums.has(normalizeForMatch(track.album))) {
      score += 3;
      reasons.push(`same album (${track.album})`);
    }
    if (track.favourite) {
      score += 1;
      reasons.push('favourite');
    }
    if ((track.rating ?? 0) >= 4) {
      score += 1;
      reasons.push(`rated ${track.rating}`);
    }
    if (score > 0) suggestions.push({ trackId: track.id, score, reasons });
  }
  return suggestions
    .sort((a, b) => b.score - a.score || a.trackId - b.trackId)
    .slice(0, Math.max(0, limit));
}

/**
 * Playlist radio: deterministic endless-similar queue — seed tracks
 * interleaved with enhance suggestions so playback continues past the
 * playlist into similar library tracks.
 */
export function playlistRadioQueue(
  library: Array<ExportableTrack & { favourite?: boolean }>,
  seedTrackIds: number[],
  limit = 100,
): number[] {
  const suggestions = enhanceSuggestions(library, seedTrackIds, limit).map((s) => s.trackId);
  const queue: number[] = [];
  const seen = new Set<number>();
  const push = (id: number) => {
    if (!seen.has(id) && queue.length < limit) {
      seen.add(id);
      queue.push(id);
    }
  };
  seedTrackIds.forEach(push);
  suggestions.forEach(push);
  return queue;
}

/** Remove tracks at the given positions (multi-select). */
export function removePositions(trackIds: number[], positions: number[]): number[] {
  const drop = new Set(positions);
  return trackIds.filter((_, index) => !drop.has(index));
}

/**
 * Move tracks at the given positions to a target index (multi-select
 * reorder), preserving their relative order.
 */
export function movePositions(
  trackIds: number[],
  positions: number[],
  targetIndex: number,
): number[] {
  const moving = new Set(positions.filter((p) => p >= 0 && p < trackIds.length));
  if (moving.size === 0) return [...trackIds];
  const moved = trackIds.filter((_, index) => moving.has(index));
  const rest = trackIds.filter((_, index) => !moving.has(index));
  const before = [...moving].filter((p) => p < targetIndex).length;
  const insertAt = Math.max(0, Math.min(rest.length, targetIndex - before));
  return [...rest.slice(0, insertAt), ...moved, ...rest.slice(insertAt)];
}

/** Expand an add selection: explicit tracks + whole album + whole artist. */
export function expandAddSelection(
  library: ExportableTrack[],
  selection: {
    trackIds?: number[] | undefined;
    album?: string | undefined;
    artist?: string | undefined;
  },
): number[] {
  const ids: number[] = [];
  const seen = new Set<number>();
  const push = (id: number) => {
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  };
  for (const id of selection.trackIds ?? []) {
    if (library.some((track) => track.id === id)) push(id);
  }
  if (selection.album) {
    const album = normalizeForMatch(selection.album);
    const artist = selection.artist ? normalizeForMatch(selection.artist) : null;
    for (const track of library) {
      if (normalizeForMatch(track.album) !== album) continue;
      if (artist && normalizeForMatch(track.artist) !== artist) continue;
      push(track.id);
    }
  } else if (selection.artist) {
    const artist = normalizeForMatch(selection.artist);
    for (const track of library) {
      if (normalizeForMatch(track.artist) === artist) push(track.id);
    }
  }
  return ids;
}

export interface PlaylistSortUndo {
  trackIds: number[];
  field: PlaylistSortField;
  direction: 'asc' | 'desc';
  at: string;
}

/** Permanent sort plus the undo snapshot that restores prior order. */
export function sortWithUndo(
  tracks: ExportableTrack[],
  field: PlaylistSortField,
  direction: 'asc' | 'desc' = 'asc',
  at = new Date().toISOString(),
): { trackIds: number[]; undo: PlaylistSortUndo } {
  return {
    trackIds: sortPlaylistTracks(tracks, field, direction).map((track) => track.id),
    undo: { trackIds: tracks.map((track) => track.id), field, direction, at },
  };
}

export function trashState(
  details: PlaylistDetails,
  now = new Date(),
): { trashed: boolean; daysLeft: number; purgeable: boolean } {
  if (!details.deletedAt)
    return { trashed: false, daysLeft: TRASH_RETENTION_DAYS, purgeable: false };
  const elapsedDays = (now.getTime() - Date.parse(details.deletedAt)) / 86_400_000;
  const daysLeft = Math.max(0, Math.ceil(TRASH_RETENTION_DAYS - elapsedDays));
  return { trashed: true, daysLeft, purgeable: elapsedDays >= TRASH_RETENTION_DAYS };
}

export function versionDiff(
  beforeIds: number[],
  afterIds: number[],
): { added: number[]; removed: number[]; reordered: boolean } {
  const before = new Set(beforeIds);
  const after = new Set(afterIds);
  const added = afterIds.filter((id) => !before.has(id));
  const removed = beforeIds.filter((id) => !after.has(id));
  const commonBefore = beforeIds.filter((id) => after.has(id));
  const commonAfter = afterIds.filter((id) => before.has(id));
  return {
    added,
    removed,
    reordered: commonBefore.some((id, index) => commonAfter[index] !== id),
  };
}
