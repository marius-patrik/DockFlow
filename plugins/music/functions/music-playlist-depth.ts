import type { playlistStats } from '@/lib/playlist-stats';
import type { PlaylistSortField } from './music-playlist-tools';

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

export type PlaylistAccess = 'owner' | 'editor' | 'viewer' | 'none';

export interface PlaylistFolderNode {
  name: string;
  path: string;
  playlistIds: number[];
  children: PlaylistFolderNode[];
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

export interface EnhanceSuggestion {
  trackId: number;
  score: number;
  reasons: string[];
}

export interface PlaylistSortUndo {
  trackIds: number[];
  field: PlaylistSortField;
  direction: 'asc' | 'desc';
  at: string;
}
