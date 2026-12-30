import {
  ACTIVITY_CAP,
  emptyPlaylistDetails,
  HISTORY_CAP,
  type PlaylistActivity,
  type PlaylistCollaborator,
  type PlaylistDetails,
  type PlaylistVersion,
} from './music-playlist-depth';
import { normalizeCoverUrl } from './normalize-cover-url';
import { normalizeFolderPath } from './normalize-folder-path';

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
