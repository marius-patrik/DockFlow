export interface AuthorIdentity {
  id: string;
  name: string;
  colour: string;
}

/** Word-style author flag colours, assigned deterministically by id. */
export const AUTHOR_COLOURS = [
  '#c00000',
  '#0070c0',
  '#548235',
  '#bf8f00',
  '#7030a0',
  '#c55a11',
  '#2e75b6',
  '#385723',
] as const;

export type PresenceMode = 'viewing' | 'editing';

export interface PresenceSession {
  author: AuthorIdentity;
  mode: PresenceMode;
  /** Document region the author is in: body, header, footer, table, footnote, textbox. */
  region: string;
  caret: number;
  selectionFrom: number;
  selectionTo: number;
  lastSeenAt: number;
  /** Author id being followed, or null. */
  following: string | null;
}

export const PRESENCE_STALE_MS = 30_000;

export interface RemoteCaretFlag {
  authorId: string;
  name: string;
  colour: string;
  region: string;
  caret: number;
  selectionFrom: number;
  selectionTo: number;
  label: string;
}

export type EditOp =
  | { kind: 'insert'; authorId: string; seq: number; pos: number; text: string }
  | { kind: 'delete'; authorId: string; seq: number; pos: number; length: number };

export interface RangeLock {
  /** Region-qualified key, e.g. "body:p12", "header:p1", "table:t2:r1c1". */
  key: string;
  authorId: string;
  authorName: string;
  acquiredAt: number;
  expiresAt: number;
}

export const LOCK_TTL_MS = 60_000;

export interface Checkout {
  authorId: string;
  authorName: string;
  checkedOutAt: number;
}

export type ShareRole = 'view' | 'comment' | 'edit';

export interface ShareLink {
  role: ShareRole;
  /** Epoch ms expiry, or null for no expiry. */
  expiresAt: number | null;
  /** Password verifier (hash) supplied by the server; null = no password. */
  passwordVerifier: string | null;
  /** Guest/anonymous access allowed on this link. */
  guestAllowed: boolean;
}

export type ShareAction = 'view' | 'comment' | 'edit' | 'share' | 'resolve-comment';

export const ROLE_ACTIONS: Record<ShareRole, ShareAction[]> = {
  view: ['view'],
  comment: ['view', 'comment', 'resolve-comment'],
  edit: ['view', 'comment', 'edit', 'resolve-comment'],
};

export interface MentionNotification {
  commentId: string;
  mentioned: string;
  assignedTask: boolean;
  at: number;
}

export interface CommentSyncState {
  id: string;
  resolved: boolean;
  resolvedBy: string | null;
  updatedAt: number;
}

export interface RevisionLike {
  author: string;
  kind: string;
}

export interface OfflineQueue {
  ops: EditOp[];
}

export type ActivityKind =
  'edit' | 'comment' | 'share' | 'lock' | 'checkout' | 'resolve' | 'join' | 'leave';

export interface ActivityEvent {
  kind: ActivityKind;
  authorId: string;
  authorName: string;
  detail: string;
  at: number;
}

export const ACTIVITY_CAP = 200;

/** Honest status for surfaces Dockflow does not host. */
export const COLLABORATION_STATUS = {
  transport:
    'Live websocket transport: presence, locks and OT-transformed edit diffs sync between clients through the server room (document.collaborationTransport).',
  guestLink:
    'Guest/anonymous link editing is permission-modelled (guestAllowed) but not exposed until link serving lands.',
  agentMeeting:
    'No Teams-equivalent agent/meeting integration; comments + @mention task assignment are the collaboration surface.',
  versionHistory: 'Version history list/restore under collaboration depends on §1 version history.',
} as const;
export { acquireLock } from './acquire-lock';
export { activityFor } from './activity-for';
export { appendActivity } from './append-activity';
export { canEditDocument } from './can-edit-document';
export { defaultShareLink } from './default-share-link';
export { enqueueOffline } from './enqueue-offline';
export { joinPresence } from './join-presence';
export { lockKey } from './lock-key';
export { makeAuthor } from './make-author';
export { mergeOfflineQueue } from './merge-offline-queue';
export { releaseLock } from './release-lock';
export { remoteCaretFlags } from './remote-caret-flags';
export { shareLinkStatus } from './share-link-status';
