/**
 * Collaboration / co-authoring (Word parity §21).
 *
 * Server-authoritative model: presence sessions, remote caret flags,
 * paragraph/range locks, operational-transform of concurrent text ops,
 * share permissions, offline op queue with merge-on-reconnect, activity
 * feed, exclusive check-out and own-changes-only undo. The transport
 * (websocket diffs between live clients, collaboration-transport.ts) plugs into these pure functions;
 * conflict semantics live here so client and server resolve identically.
 * Contract: .agents/notes/requirements/document-collaboration.md.
 * Form follows function.
 */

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

export function authorColour(authorId: string): string {
  let hash = 0;
  for (const char of authorId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AUTHOR_COLOURS[hash % AUTHOR_COLOURS.length] as string;
}

export function makeAuthor(id: string, name: string): AuthorIdentity {
  return { id, name: name.trim() || 'Anonymous', colour: authorColour(id) };
}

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

export function joinPresence(
  sessions: PresenceSession[],
  author: AuthorIdentity,
  now: number,
  mode: PresenceMode = 'editing',
): PresenceSession[] {
  const rest = sessions.filter((s) => s.author.id !== author.id);
  return [
    ...rest,
    {
      author,
      mode,
      region: 'body',
      caret: 0,
      selectionFrom: 0,
      selectionTo: 0,
      lastSeenAt: now,
      following: null,
    },
  ];
}

export function heartbeat(
  sessions: PresenceSession[],
  authorId: string,
  patch: Partial<Omit<PresenceSession, 'author'>>,
  now: number,
): PresenceSession[] {
  return sessions.map((s) => (s.author.id === authorId ? { ...s, ...patch, lastSeenAt: now } : s));
}

export function leavePresence(sessions: PresenceSession[], authorId: string): PresenceSession[] {
  return sessions.filter((s) => s.author.id !== authorId);
}

/** Drops sessions whose heartbeat is older than the stale window. */
export function prunePresence(sessions: PresenceSession[], now: number): PresenceSession[] {
  return sessions.filter((s) => now - s.lastSeenAt <= PRESENCE_STALE_MS);
}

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

/** Caret/selection flags for everyone except the local author. */
export function remoteCaretFlags(
  sessions: PresenceSession[],
  localAuthorId: string,
  docLength: number,
): RemoteCaretFlag[] {
  const clamp = (pos: number) => Math.max(0, Math.min(docLength, pos));
  return sessions
    .filter((s) => s.author.id !== localAuthorId)
    .map((s) => ({
      authorId: s.author.id,
      name: s.author.name,
      colour: s.author.colour,
      region: s.region,
      caret: clamp(s.caret),
      selectionFrom: clamp(Math.min(s.selectionFrom, s.selectionTo)),
      selectionTo: clamp(Math.max(s.selectionFrom, s.selectionTo)),
      label: s.author.name,
    }));
}

/** Follow target must be a present author other than oneself. */
export function followAuthor(
  sessions: PresenceSession[],
  authorId: string,
  targetId: string | null,
): PresenceSession[] {
  if (
    targetId !== null &&
    (targetId === authorId || !sessions.some((s) => s.author.id === targetId))
  ) {
    return sessions;
  }
  return sessions.map((s) => (s.author.id === authorId ? { ...s, following: targetId } : s));
}

/* ------------------------------------------------------------------ ops */

export type EditOp =
  | { kind: 'insert'; authorId: string; seq: number; pos: number; text: string }
  | { kind: 'delete'; authorId: string; seq: number; pos: number; length: number };

export function applyOp(text: string, op: EditOp): string {
  const pos = Math.max(0, Math.min(text.length, op.pos));
  if (op.kind === 'insert') return text.slice(0, pos) + op.text + text.slice(pos);
  return text.slice(0, pos) + text.slice(pos + Math.max(0, op.length));
}

export function applyOps(text: string, ops: EditOp[]): string {
  return ops.reduce(applyOp, text);
}

/**
 * Operational transform: rebase `op` so it applies after concurrent `other`
 * (same base revision). Insert/insert ties break by author id then seq so
 * every replica converges to the same order.
 */
export function transformOp(op: EditOp, other: EditOp): EditOp {
  if (other.kind === 'insert') {
    const shift =
      other.pos < op.pos ||
      (other.pos === op.pos &&
        (other.authorId < op.authorId || (other.authorId === op.authorId && other.seq < op.seq)));
    return shift ? { ...op, pos: op.pos + other.text.length } : op;
  }
  // other is a delete of [pos, pos+length)
  const delEnd = other.pos + other.length;
  if (op.pos >= delEnd) return { ...op, pos: op.pos - other.length };
  if (op.pos > other.pos) {
    // Inside the deleted range: collapse to its start; a delete shrinks.
    if (op.kind === 'delete') {
      const overlap = Math.min(op.pos + op.length, delEnd) - op.pos;
      return { ...op, pos: other.pos, length: Math.max(0, op.length - overlap) };
    }
    return { ...op, pos: other.pos };
  }
  if (op.kind === 'delete' && op.pos + op.length > other.pos) {
    const overlap = Math.min(op.pos + op.length, delEnd) - other.pos;
    return { ...op, length: Math.max(0, op.length - overlap) };
  }
  return op;
}

export function transformAgainst(op: EditOp, others: EditOp[]): EditOp {
  return others.reduce(transformOp, op);
}

/** Inverse op for undo; insert inverse needs the inserted text length. */
export function invertOp(op: EditOp, deletedText = ''): EditOp {
  if (op.kind === 'insert') {
    return {
      kind: 'delete',
      authorId: op.authorId,
      seq: op.seq,
      pos: op.pos,
      length: op.text.length,
    };
  }
  return { kind: 'insert', authorId: op.authorId, seq: op.seq, pos: op.pos, text: deletedText };
}

/**
 * Undo isolated to own changes: the next undoable op is the author's most
 * recent op, transformed over everyone else's later ops; other authors'
 * work is never reverted.
 */
export function ownUndoOp(history: EditOp[], authorId: string): EditOp | null {
  const index = history.map((op) => op.authorId).lastIndexOf(authorId);
  if (index < 0) return null;
  const own = history[index] as EditOp;
  const later = history.slice(index + 1).filter((op) => op.authorId !== authorId);
  return transformAgainst(invertOp(own), later);
}

/* ---------------------------------------------------------------- locks */

export interface RangeLock {
  /** Region-qualified key, e.g. "body:p12", "header:p1", "table:t2:r1c1". */
  key: string;
  authorId: string;
  authorName: string;
  acquiredAt: number;
  expiresAt: number;
}

export const LOCK_TTL_MS = 60_000;

export function lockKey(region: string, blockId: string): string {
  return `${region}:${blockId}`;
}

export function acquireLock(
  locks: RangeLock[],
  key: string,
  author: AuthorIdentity,
  now: number,
): { locks: RangeLock[]; granted: boolean; holder: RangeLock | null } {
  const live = locks.filter((l) => l.expiresAt > now);
  const existing = live.find((l) => l.key === key);
  if (existing && existing.authorId !== author.id) {
    return { locks: live, granted: false, holder: existing };
  }
  const lock: RangeLock = {
    key,
    authorId: author.id,
    authorName: author.name,
    acquiredAt: existing?.acquiredAt ?? now,
    expiresAt: now + LOCK_TTL_MS,
  };
  return {
    locks: [...live.filter((l) => l.key !== key), lock],
    granted: true,
    holder: lock,
  };
}

export function releaseLock(locks: RangeLock[], key: string, authorId: string): RangeLock[] {
  return locks.filter((l) => !(l.key === key && l.authorId === authorId));
}

/** Block author = current lock holder for the block, if any. */
export function blockAuthor(locks: RangeLock[], key: string, now: number): RangeLock | null {
  return locks.find((l) => l.key === key && l.expiresAt > now) ?? null;
}

export function canEditBlock(
  locks: RangeLock[],
  key: string,
  authorId: string,
  now: number,
): boolean {
  const holder = blockAuthor(locks, key, now);
  return holder === null || holder.authorId === authorId;
}

/* ------------------------------------------------------------- checkout */

export interface Checkout {
  authorId: string;
  authorName: string;
  checkedOutAt: number;
}

/** Exclusive edit: while checked out, only the holder may edit. */
export function canEditDocument(checkout: Checkout | null, authorId: string): boolean {
  return checkout === null || checkout.authorId === authorId;
}

/* ---------------------------------------------------------- permissions */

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

export function defaultShareLink(): ShareLink {
  return { role: 'view', expiresAt: null, passwordVerifier: null, guestAllowed: false };
}

export type ShareAction = 'view' | 'comment' | 'edit' | 'share' | 'resolve-comment';

const ROLE_ACTIONS: Record<ShareRole, ShareAction[]> = {
  view: ['view'],
  comment: ['view', 'comment', 'resolve-comment'],
  edit: ['view', 'comment', 'edit', 'resolve-comment'],
};

export function shareLinkStatus(
  link: ShareLink,
  now: number,
): 'active' | 'expired' | 'password-required' {
  if (link.expiresAt !== null && link.expiresAt <= now) return 'expired';
  if (link.passwordVerifier) return 'password-required';
  return 'active';
}

export function canPerform(
  link: ShareLink,
  action: ShareAction,
  now: number,
  opts: { isGuest?: boolean; passwordVerified?: boolean } = {},
): boolean {
  if (link.expiresAt !== null && link.expiresAt <= now) return false;
  if (opts.isGuest && !link.guestAllowed) return false;
  if (link.passwordVerifier && !opts.passwordVerified) return false;
  if (action === 'share') return false; // resharing is owner-only, never via link
  return ROLE_ACTIONS[link.role].includes(action);
}

/* ------------------------------------------------------- comments sync */

export interface MentionNotification {
  commentId: string;
  mentioned: string;
  assignedTask: boolean;
  at: number;
}

/** @mentions in a comment body (Word: mention assigns + notifies). */
export function mentionNotifications(
  commentId: string,
  body: string,
  now: number,
): MentionNotification[] {
  const names = [...body.matchAll(/@([\p{L}\p{N}._-]+)/gu)].map((m) => m[1] as string);
  return [...new Set(names)].map((mentioned) => ({
    commentId,
    mentioned,
    assignedTask: true,
    at: now,
  }));
}

export interface CommentSyncState {
  id: string;
  resolved: boolean;
  resolvedBy: string | null;
  updatedAt: number;
}

/** Resolve/reopen sync: last writer wins by timestamp, idempotent replay. */
export function applyCommentSync(
  states: CommentSyncState[],
  incoming: CommentSyncState,
): CommentSyncState[] {
  const existing = states.find((s) => s.id === incoming.id);
  if (existing && existing.updatedAt >= incoming.updatedAt) return states;
  return [...states.filter((s) => s.id !== incoming.id), incoming];
}

/* ------------------------------------------------------------ track by */

export interface RevisionLike {
  author: string;
  kind: string;
}

export function revisionsByAuthor<T extends RevisionLike>(
  revisions: T[],
): { author: string; colour: string; count: number; revisions: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const revision of revisions) {
    groups.set(revision.author, [...(groups.get(revision.author) ?? []), revision]);
  }
  return [...groups.entries()]
    .map(([author, list]) => ({
      author,
      colour: authorColour(author),
      count: list.length,
      revisions: list,
    }))
    .sort((a, b) => b.count - a.count || a.author.localeCompare(b.author));
}

/* --------------------------------------------------------- offline queue */

export interface OfflineQueue {
  ops: EditOp[];
}

export function enqueueOffline(queue: OfflineQueue, op: EditOp): OfflineQueue {
  return { ops: [...queue.ops, op] };
}

/**
 * Merge on reconnect: queued ops transform over everything that landed
 * while offline; ops that collapse to no-ops surface as conflicts instead
 * of silently diverging.
 */
export function mergeOfflineQueue(
  queue: OfflineQueue,
  landedWhileOffline: EditOp[],
): { merged: EditOp[]; conflicts: EditOp[] } {
  const merged: EditOp[] = [];
  const conflicts: EditOp[] = [];
  for (const op of queue.ops) {
    const rebased = transformAgainst(op, [...landedWhileOffline, ...merged]);
    if (rebased.kind === 'delete' && rebased.length === 0) conflicts.push(op);
    else if (rebased.kind === 'insert' && rebased.text.length === 0) conflicts.push(op);
    else merged.push(rebased);
  }
  return { merged, conflicts };
}

/* -------------------------------------------------------------- activity */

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

export function appendActivity(feed: ActivityEvent[], event: ActivityEvent): ActivityEvent[] {
  return [...feed, event].slice(-ACTIVITY_CAP);
}

export function activityFor(feed: ActivityEvent[], kind?: ActivityKind): ActivityEvent[] {
  const list = kind ? feed.filter((e) => e.kind === kind) : feed;
  return [...list].sort((a, b) => b.at - a.at);
}

/* --------------------------------------------------------------- status */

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
