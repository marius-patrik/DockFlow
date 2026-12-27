/**
 * Image collaboration, cloud & sharing (§24) — pure logic.
 *
 * The server owns documents per account; this module is the contract for
 * everything layered on top: roles/permissions, invites, share-for-review
 * links (only token hashes are ever stored), comment pins with replies and
 * @mentions, live presence + lock-based co-editing, cloud version history
 * entries, offline operation queue + sync state, shared libraries/presets,
 * document-font activation, the local stock catalogue (watermark preview,
 * license on use) and the web/mobile companion status. No I/O here; the
 * server (`src/server/image-collaboration.ts`) persists and renders.
 */

export type CollabRole = 'viewer' | 'commenter' | 'editor' | 'owner';
export type InviteRole = Exclude<CollabRole, 'owner'>;
export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'revoked';

export interface ImageInvite {
  id: string;
  email: string;
  role: InviteRole;
  status: InviteStatus;
  userId: string | null;
  displayName: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
}

export interface ShareLink {
  id: string;
  label: string;
  role: 'viewer' | 'commenter';
  /** SHA-256 hex of the bearer token; the token itself is shown once. */
  tokenHash: string;
  allowGuestComment: boolean;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  redeemCount: number;
}

export interface CommentReply {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  mentions: string[];
  createdAt: string;
}

export interface ImageComment {
  id: string;
  authorId: string;
  authorName: string;
  /** Pin position as a fraction of canvas size (0..1), resize-proof. */
  x: number;
  y: number;
  layerId: string | null;
  body: string;
  mentions: string[];
  resolved: boolean;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  replies: CommentReply[];
}

export interface PresenceEntry {
  userId: string;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
  selectionLabel: string | null;
  layerId: string | null;
  updatedAt: string;
}

export interface EditLock {
  userId: string;
  name: string;
  acquiredAt: string;
  expiresAt: string;
}

export interface VersionEntry {
  id: string;
  label: string;
  note: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  checksum: string;
  sizeBytes: number;
  layerCount: number;
  width: number;
  height: number;
}

export interface OfflineOp {
  id: string;
  kind: string;
  label: string;
  target: string | null;
  queuedAt: string;
}

export type SharedLibraryKind =
  'library' | 'presets' | 'swatches' | 'brushes' | 'gradients' | 'styles' | 'actions';

export interface SharedLibrary {
  id: string;
  name: string;
  kind: SharedLibraryKind;
  ownerId: string;
  visibility: 'team' | 'invite-only';
  sharedWith: { email: string; role: InviteRole }[];
  itemCount: number;
  updatedAt: string;
}

export interface StockLicense {
  id: string;
  assetId: string;
  licensedBy: string;
  licensedAt: string;
  terms: string;
  exportCount: number;
}

export interface CollaborationState {
  documentId: string;
  ownerId: string;
  ownerEmail: string | null;
  createdAt: string;
  updatedAt: string;
  invites: ImageInvite[];
  links: ShareLink[];
  comments: ImageComment[];
  presence: PresenceEntry[];
  lock: EditLock | null;
  versions: VersionEntry[];
  libraries: SharedLibrary[];
  licenses: StockLicense[];
  activatedFonts: string[];
  sync: { lastSyncedAt: string | null; offline: boolean; queuedOps: OfflineOp[] };
}

export interface RolePermissions {
  view: boolean;
  comment: boolean;
  edit: boolean;
  share: boolean;
  resolveAnyComment: boolean;
  restoreVersion: boolean;
  deleteDocument: boolean;
}

export function rolePermissions(role: CollabRole | null): RolePermissions {
  const rank =
    role === 'owner'
      ? 4
      : role === 'editor'
        ? 3
        : role === 'commenter'
          ? 2
          : role === 'viewer'
            ? 1
            : 0;
  return {
    view: rank >= 1,
    comment: rank >= 2,
    edit: rank >= 3,
    share: rank >= 4,
    resolveAnyComment: rank >= 3,
    restoreVersion: rank >= 3,
    deleteDocument: rank >= 4,
  };
}

const clamp01 = (n: unknown, fallback = 0.5) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');
const iso = (v: unknown, fallback: string) =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : fallback;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));

export function extractMentions(body: string): string[] {
  const found = new Set<string>();
  for (const match of body.matchAll(/@([\w.+-]+(?:@[\w-]+\.[\w.]+)?)/g)) {
    const mention = match[1]!.toLowerCase();
    if (mention.length >= 2) found.add(mention);
  }
  return [...found].slice(0, 20);
}

const PRESENCE_COLORS = [
  '#e5484d',
  '#f76b15',
  '#ffb224',
  '#30a46c',
  '#0090ff',
  '#6e56cf',
  '#d6409f',
  '#12a594',
];
export function presenceColor(userId: string): string {
  let hash = 0;
  for (const ch of userId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PRESENCE_COLORS[hash % PRESENCE_COLORS.length]!;
}

/** FNV-1a checksum for version entries (deterministic, content-derived). */
export function contentChecksum(content: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function emptyCollaborationState(
  documentId: string,
  ownerId: string,
  ownerEmail: string | null = null,
  now = new Date().toISOString(),
): CollaborationState {
  return {
    documentId,
    ownerId,
    ownerEmail: ownerEmail ? normalizeEmail(ownerEmail) : null,
    createdAt: now,
    updatedAt: now,
    invites: [],
    links: [],
    comments: [],
    presence: [],
    lock: null,
    versions: [],
    libraries: [],
    licenses: [],
    activatedFonts: [],
    sync: { lastSyncedAt: null, offline: false, queuedOps: [] },
  };
}

const inviteRoles: InviteRole[] = ['viewer', 'commenter', 'editor'];
const asInviteRole = (v: unknown): InviteRole =>
  inviteRoles.includes(v as InviteRole) ? (v as InviteRole) : 'viewer';

/** Repair/clamp any persisted collaboration state; junk in, safe state out. */
export function normalizeCollaborationState(
  raw: unknown,
  fallback: { documentId: string; ownerId: string; ownerEmail?: string | null },
): CollaborationState {
  const now = new Date().toISOString();
  const base = emptyCollaborationState(
    fallback.documentId,
    fallback.ownerId,
    fallback.ownerEmail ?? null,
    now,
  );
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const sync = (r.sync ?? {}) as Record<string, unknown>;
  return {
    documentId: str(r.documentId, 80) || base.documentId,
    ownerId: str(r.ownerId, 80) || base.ownerId,
    ownerEmail: typeof r.ownerEmail === 'string' ? normalizeEmail(r.ownerEmail) : base.ownerEmail,
    createdAt: iso(r.createdAt, now),
    updatedAt: iso(r.updatedAt, now),
    invites: arr<Record<string, unknown>>(r.invites)
      .filter((i) => isEmail(str(i.email, 200)))
      .slice(-100)
      .map((i) => ({
        id: str(i.id, 80),
        email: normalizeEmail(str(i.email, 200)),
        role: asInviteRole(i.role),
        status: (['pending', 'accepted', 'declined', 'revoked'].includes(str(i.status))
          ? str(i.status)
          : 'pending') as InviteStatus,
        userId: typeof i.userId === 'string' ? i.userId : null,
        displayName: typeof i.displayName === 'string' ? i.displayName.slice(0, 100) : null,
        createdAt: iso(i.createdAt, now),
        updatedAt: iso(i.updatedAt, now),
        expiresAt: typeof i.expiresAt === 'string' ? iso(i.expiresAt, now) : null,
      })),
    links: arr<Record<string, unknown>>(r.links)
      .filter((l) => /^[a-f0-9]{64}$/.test(str(l.tokenHash, 64)))
      .slice(-50)
      .map((l) => ({
        id: str(l.id, 80),
        label: str(l.label, 100) || 'Share for review',
        role: l.role === 'commenter' ? 'commenter' : 'viewer',
        tokenHash: str(l.tokenHash, 64),
        allowGuestComment: l.allowGuestComment === true,
        createdAt: iso(l.createdAt, now),
        expiresAt: typeof l.expiresAt === 'string' ? iso(l.expiresAt, now) : null,
        revokedAt: typeof l.revokedAt === 'string' ? iso(l.revokedAt, now) : null,
        redeemCount: Math.max(0, Math.floor(Number(l.redeemCount) || 0)),
      })),
    comments: arr<Record<string, unknown>>(r.comments)
      .filter((c) => str(c.body, 4000).trim())
      .slice(-500)
      .map((c) => ({
        id: str(c.id, 80),
        authorId: str(c.authorId, 80),
        authorName: str(c.authorName, 100) || 'Guest',
        x: clamp01(c.x),
        y: clamp01(c.y),
        layerId: typeof c.layerId === 'string' ? c.layerId : null,
        body: str(c.body, 4000),
        mentions: extractMentions(str(c.body, 4000)),
        resolved: c.resolved === true,
        resolvedBy: typeof c.resolvedBy === 'string' ? c.resolvedBy : null,
        resolvedAt: typeof c.resolvedAt === 'string' ? iso(c.resolvedAt, now) : null,
        createdAt: iso(c.createdAt, now),
        updatedAt: iso(c.updatedAt, now),
        replies: arr<Record<string, unknown>>(c.replies)
          .filter((reply) => str(reply.body, 4000).trim())
          .slice(-100)
          .map((reply) => ({
            id: str(reply.id, 80),
            authorId: str(reply.authorId, 80),
            authorName: str(reply.authorName, 100) || 'Guest',
            body: str(reply.body, 4000),
            mentions: extractMentions(str(reply.body, 4000)),
            createdAt: iso(reply.createdAt, now),
          })),
      })),
    presence: arr<Record<string, unknown>>(r.presence)
      .filter((p) => str(p.userId, 80))
      .slice(-50)
      .map((p) => ({
        userId: str(p.userId, 80),
        name: str(p.name, 100) || 'Collaborator',
        color: /^#[a-f0-9]{6}$/i.test(str(p.color, 7))
          ? str(p.color, 7)
          : presenceColor(str(p.userId, 80)),
        cursor:
          p.cursor && typeof p.cursor === 'object'
            ? {
                x: clamp01((p.cursor as Record<string, unknown>).x),
                y: clamp01((p.cursor as Record<string, unknown>).y),
              }
            : null,
        selectionLabel:
          typeof p.selectionLabel === 'string' ? p.selectionLabel.slice(0, 200) : null,
        layerId: typeof p.layerId === 'string' ? p.layerId : null,
        updatedAt: iso(p.updatedAt, now),
      })),
    lock:
      r.lock && typeof r.lock === 'object' && str((r.lock as Record<string, unknown>).userId, 80)
        ? {
            userId: str((r.lock as Record<string, unknown>).userId, 80),
            name: str((r.lock as Record<string, unknown>).name, 100) || 'Collaborator',
            acquiredAt: iso((r.lock as Record<string, unknown>).acquiredAt, now),
            expiresAt: iso((r.lock as Record<string, unknown>).expiresAt, now),
          }
        : null,
    versions: arr<Record<string, unknown>>(r.versions)
      .filter((v) => str(v.id, 80))
      .slice(-50)
      .map((v) => ({
        id: str(v.id, 80),
        label: str(v.label, 120) || 'Version',
        note: str(v.note, 500),
        authorId: str(v.authorId, 80),
        authorName: str(v.authorName, 100) || 'Collaborator',
        createdAt: iso(v.createdAt, now),
        checksum: str(v.checksum, 64),
        sizeBytes: Math.max(0, Math.floor(Number(v.sizeBytes) || 0)),
        layerCount: Math.max(0, Math.floor(Number(v.layerCount) || 0)),
        width: Math.max(0, Math.floor(Number(v.width) || 0)),
        height: Math.max(0, Math.floor(Number(v.height) || 0)),
      })),
    libraries: arr<Record<string, unknown>>(r.libraries)
      .filter((l) => str(l.name, 120).trim())
      .slice(-50)
      .map((l) => ({
        id: str(l.id, 80),
        name: str(l.name, 120),
        kind: ([
          'library',
          'presets',
          'swatches',
          'brushes',
          'gradients',
          'styles',
          'actions',
        ].includes(str(l.kind))
          ? str(l.kind)
          : 'library') as SharedLibraryKind,
        ownerId: str(l.ownerId, 80),
        visibility: l.visibility === 'team' ? 'team' : 'invite-only',
        sharedWith: arr<Record<string, unknown>>(l.sharedWith)
          .filter((s) => isEmail(str(s.email, 200)))
          .slice(0, 100)
          .map((s) => ({ email: normalizeEmail(str(s.email, 200)), role: asInviteRole(s.role) })),
        itemCount: Math.max(0, Math.floor(Number(l.itemCount) || 0)),
        updatedAt: iso(l.updatedAt, now),
      })),
    licenses: arr<Record<string, unknown>>(r.licenses)
      .filter((l) => str(l.assetId, 80))
      .slice(-100)
      .map((l) => ({
        id: str(l.id, 80),
        assetId: str(l.assetId, 80),
        licensedBy: str(l.licensedBy, 80),
        licensedAt: iso(l.licensedAt, now),
        terms: str(l.terms, 500),
        exportCount: Math.max(0, Math.floor(Number(l.exportCount) || 0)),
      })),
    activatedFonts: [
      ...new Set(
        arr<string>(r.activatedFonts)
          .map((f) => str(f, 100))
          .filter(Boolean),
      ),
    ].slice(0, 100),
    sync: {
      lastSyncedAt: typeof sync.lastSyncedAt === 'string' ? iso(sync.lastSyncedAt, now) : null,
      offline: sync.offline === true,
      queuedOps: arr<Record<string, unknown>>(sync.queuedOps)
        .filter((o) => str(o.kind, 80))
        .slice(-200)
        .map((o) => ({
          id: str(o.id, 80),
          kind: str(o.kind, 80),
          label: str(o.label, 200) || str(o.kind, 80),
          target: typeof o.target === 'string' ? o.target.slice(0, 120) : null,
          queuedAt: iso(o.queuedAt, now),
        })),
    },
  };
}

export const inviteExpired = (invite: ImageInvite, now = new Date()) =>
  invite.status === 'pending' &&
  !!invite.expiresAt &&
  Date.parse(invite.expiresAt) <= now.getTime();

/** Role a signed-in user holds on the document, or null for no access.
 * Pending invites grant nothing until accepted. */
export function effectiveRole(
  state: CollaborationState,
  user: { id: string; email?: string | null },
): CollabRole | null {
  if (user.id === state.ownerId) return 'owner';
  const email = user.email ? normalizeEmail(user.email) : null;
  const invite = state.invites.find(
    (i) =>
      i.status === 'accepted' && (i.userId === user.id || (email !== null && i.email === email)),
  );
  return invite?.role ?? null;
}

export function upsertInvite(
  state: CollaborationState,
  input: {
    id: string;
    email: string;
    role: InviteRole;
    expiresDays?: number | undefined;
    now?: Date;
  },
): CollaborationState {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) throw new Error('A valid email address is required');
  if (state.ownerEmail === email) throw new Error('The owner already has full access');
  const now = input.now ?? new Date();
  const expiresAt =
    input.expiresDays && input.expiresDays > 0
      ? new Date(now.getTime() + Math.min(365, input.expiresDays) * 86_400_000).toISOString()
      : null;
  const existing = state.invites.find((i) => i.email === email && i.status !== 'revoked');
  const invites = existing
    ? state.invites.map((i) =>
        i.id === existing.id
          ? {
              ...i,
              role: input.role,
              status: i.status === 'accepted' ? i.status : ('pending' as const),
              expiresAt,
              updatedAt: now.toISOString(),
            }
          : i,
      )
    : [
        ...state.invites,
        {
          id: input.id,
          email,
          role: input.role,
          status: 'pending' as const,
          userId: null,
          displayName: null,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          expiresAt,
        },
      ];
  return { ...state, invites: invites.slice(-100), updatedAt: now.toISOString() };
}

export function setInviteStatus(
  state: CollaborationState,
  inviteId: string,
  status: InviteStatus,
  user: { id: string; name?: string | null | undefined } | null,
  now = new Date(),
): CollaborationState {
  return {
    ...state,
    updatedAt: now.toISOString(),
    invites: state.invites.map((i) =>
      i.id === inviteId
        ? {
            ...i,
            status,
            userId: status === 'accepted' && user ? user.id : i.userId,
            displayName: status === 'accepted' && user?.name ? user.name : i.displayName,
            updatedAt: now.toISOString(),
          }
        : i,
    ),
  };
}

export function addShareLink(
  state: CollaborationState,
  input: {
    id: string;
    tokenHash: string;
    role: 'viewer' | 'commenter';
    label?: string | undefined;
    allowGuestComment?: boolean | undefined;
    expiresDays?: number | undefined;
    now?: Date | undefined;
  },
): CollaborationState {
  const now = input.now ?? new Date();
  const link: ShareLink = {
    id: input.id,
    label: (input.label ?? 'Share for review').slice(0, 100),
    role: input.role,
    tokenHash: input.tokenHash,
    allowGuestComment: input.allowGuestComment === true,
    createdAt: now.toISOString(),
    expiresAt:
      input.expiresDays && input.expiresDays > 0
        ? new Date(now.getTime() + Math.min(365, input.expiresDays) * 86_400_000).toISOString()
        : null,
    revokedAt: null,
    redeemCount: 0,
  };
  return { ...state, links: [...state.links, link].slice(-50), updatedAt: now.toISOString() };
}

export const redeemableLink = (state: CollaborationState, tokenHash: string, now = new Date()) =>
  state.links.find(
    (l) =>
      l.tokenHash === tokenHash &&
      !l.revokedAt &&
      (!l.expiresAt || Date.parse(l.expiresAt) > now.getTime()),
  ) ?? null;

export function addComment(
  state: CollaborationState,
  input: {
    id: string;
    authorId: string;
    authorName: string;
    x: number;
    y: number;
    layerId?: string | null;
    body: string;
    now?: Date | undefined;
  },
): CollaborationState {
  const body = input.body.trim().slice(0, 4000);
  if (!body) throw new Error('Comment body is required');
  const now = (input.now ?? new Date()).toISOString();
  const comment: ImageComment = {
    id: input.id,
    authorId: input.authorId,
    authorName: input.authorName.slice(0, 100) || 'Guest',
    x: clamp01(input.x),
    y: clamp01(input.y),
    layerId: input.layerId ?? null,
    body,
    mentions: extractMentions(body),
    resolved: false,
    resolvedBy: null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
    replies: [],
  };
  return { ...state, comments: [...state.comments, comment].slice(-500), updatedAt: now };
}

export function replyToComment(
  state: CollaborationState,
  commentId: string,
  reply: { id: string; authorId: string; authorName: string; body: string; now?: Date | undefined },
): CollaborationState {
  const body = reply.body.trim().slice(0, 4000);
  if (!body) throw new Error('Reply body is required');
  const now = (reply.now ?? new Date()).toISOString();
  return {
    ...state,
    updatedAt: now,
    comments: state.comments.map((c) =>
      c.id === commentId
        ? {
            ...c,
            updatedAt: now,
            replies: [
              ...c.replies,
              {
                id: reply.id,
                authorId: reply.authorId,
                authorName: reply.authorName.slice(0, 100) || 'Guest',
                body,
                mentions: extractMentions(body),
                createdAt: now,
              },
            ].slice(-100),
          }
        : c,
    ),
  };
}

export function setCommentResolved(
  state: CollaborationState,
  commentId: string,
  resolved: boolean,
  byUserId: string,
  now = new Date(),
): CollaborationState {
  return {
    ...state,
    updatedAt: now.toISOString(),
    comments: state.comments.map((c) =>
      c.id === commentId
        ? {
            ...c,
            resolved,
            resolvedBy: resolved ? byUserId : null,
            resolvedAt: resolved ? now.toISOString() : null,
            updatedAt: now.toISOString(),
          }
        : c,
    ),
  };
}

export const commentSummary = (state: CollaborationState) => ({
  total: state.comments.length,
  unresolved: state.comments.filter((c) => !c.resolved).length,
  resolved: state.comments.filter((c) => c.resolved).length,
  replies: state.comments.reduce((n, c) => n + c.replies.length, 0),
  mentions: [
    ...new Set(
      state.comments.flatMap((c) => [...c.mentions, ...c.replies.flatMap((r) => r.mentions)]),
    ),
  ],
});

export function upsertPresence(
  state: CollaborationState,
  entry: Omit<PresenceEntry, 'color' | 'updatedAt'> & { now?: Date | undefined },
): CollaborationState {
  const now = (entry.now ?? new Date()).toISOString();
  const next: PresenceEntry = {
    userId: entry.userId,
    name: entry.name.slice(0, 100) || 'Collaborator',
    color: presenceColor(entry.userId),
    cursor: entry.cursor ? { x: clamp01(entry.cursor.x), y: clamp01(entry.cursor.y) } : null,
    selectionLabel: entry.selectionLabel?.slice(0, 200) ?? null,
    layerId: entry.layerId,
    updatedAt: now,
  };
  return {
    ...state,
    presence: [...state.presence.filter((p) => p.userId !== entry.userId), next].slice(-50),
  };
}

export const activePresence = (state: CollaborationState, now = new Date(), ttlMs = 45_000) =>
  state.presence.filter((p) => now.getTime() - Date.parse(p.updatedAt) <= ttlMs);

/** Lock-based co-editing: one editor holds the lock; it expires so a
 * crashed tab never wedges the document. Same user re-acquiring renews. */
export function acquireLock(
  state: CollaborationState,
  user: { id: string; name: string },
  now = new Date(),
  ttlMs = 120_000,
): { state: CollaborationState; acquired: boolean; heldBy: EditLock | null } {
  const current = state.lock;
  if (current && current.userId !== user.id && Date.parse(current.expiresAt) > now.getTime()) {
    return { state, acquired: false, heldBy: current };
  }
  const lock: EditLock = {
    userId: user.id,
    name: user.name.slice(0, 100) || 'Collaborator',
    acquiredAt: current?.userId === user.id ? current.acquiredAt : now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
  };
  return { state: { ...state, lock, updatedAt: now.toISOString() }, acquired: true, heldBy: lock };
}

export const releaseLock = (state: CollaborationState, userId: string, force = false) =>
  state.lock && (force || state.lock.userId === userId)
    ? { ...state, lock: null, updatedAt: new Date().toISOString() }
    : state;

export const lockStatus = (state: CollaborationState, now = new Date()) =>
  state.lock && Date.parse(state.lock.expiresAt) > now.getTime() ? state.lock : null;

export function addVersionEntry(
  state: CollaborationState,
  entry: VersionEntry,
  cap = 50,
): CollaborationState {
  return {
    ...state,
    versions: [...state.versions.filter((v) => v.id !== entry.id), entry].slice(-cap),
    updatedAt: entry.createdAt,
  };
}

export type SyncStatus = 'synced' | 'ahead' | 'behind' | 'conflict' | 'offline' | 'never-synced';

export function syncStatus(input: {
  localUpdatedAt: string | null;
  cloudUpdatedAt: string | null;
  lastSyncedAt: string | null;
  queuedOps: number;
  offline: boolean;
}): { status: SyncStatus; message: string } {
  if (input.offline) {
    return {
      status: 'offline',
      message: input.queuedOps
        ? `Offline — ${input.queuedOps} operation(s) queued for sync`
        : 'Offline — changes are cached locally',
    };
  }
  if (!input.lastSyncedAt) return { status: 'never-synced', message: 'Not synced yet' };
  const local = input.localUpdatedAt ? Date.parse(input.localUpdatedAt) : 0;
  const cloud = input.cloudUpdatedAt ? Date.parse(input.cloudUpdatedAt) : 0;
  const synced = Date.parse(input.lastSyncedAt);
  const localAhead = local > synced || input.queuedOps > 0;
  const cloudAhead = cloud > synced;
  if (localAhead && cloudAhead)
    return { status: 'conflict', message: 'Both copies changed since last sync' };
  if (localAhead) return { status: 'ahead', message: 'Local changes waiting to sync' };
  if (cloudAhead) return { status: 'behind', message: 'A newer cloud version is available' };
  return { status: 'synced', message: 'All changes synced' };
}

/** Queue an offline operation; re-queueing the same kind+target coalesces
 * (latest label wins) so a long offline stroke session stays one entry. */
export function queueOfflineOp(state: CollaborationState, op: OfflineOp): CollaborationState {
  const rest = state.sync.queuedOps.filter((o) => !(o.kind === op.kind && o.target === op.target));
  return {
    ...state,
    sync: { ...state.sync, offline: true, queuedOps: [...rest, op].slice(-200) },
  };
}

export function flushOfflineQueue(state: CollaborationState, now = new Date()) {
  const flushed = state.sync.queuedOps;
  return {
    flushed,
    state: {
      ...state,
      updatedAt: now.toISOString(),
      sync: { lastSyncedAt: now.toISOString(), offline: false, queuedOps: [] },
    } satisfies CollaborationState,
  };
}

export function shareLibrary(
  state: CollaborationState,
  library: Omit<SharedLibrary, 'updatedAt'> & { now?: Date | undefined },
): CollaborationState {
  const now = (library.now ?? new Date()).toISOString();
  const entry: SharedLibrary = {
    id: library.id,
    name: library.name.slice(0, 120),
    kind: library.kind,
    ownerId: library.ownerId,
    visibility: library.visibility,
    sharedWith: library.sharedWith
      .filter((s) => isEmail(s.email))
      .map((s) => ({ email: normalizeEmail(s.email), role: s.role }))
      .slice(0, 100),
    itemCount: Math.max(0, Math.floor(library.itemCount)),
    updatedAt: now,
  };
  return {
    ...state,
    libraries: [...state.libraries.filter((l) => l.id !== entry.id), entry].slice(-50),
    updatedAt: now,
  };
}

export const teamWorkspaceSummary = (
  states: CollaborationState[],
  user: { id: string; email?: string | null },
) => {
  const sharedWithMe = states.filter(
    (s) => effectiveRole(s, user) !== null && s.ownerId !== user.id,
  );
  const sharedByMe = states.filter(
    (s) => s.ownerId === user.id && s.invites.some((i) => i.status === 'accepted'),
  );
  const libraries = states.flatMap((s) =>
    s.libraries.filter(
      (l) =>
        l.ownerId === user.id ||
        l.visibility === 'team' ||
        (user.email && l.sharedWith.some((share) => share.email === normalizeEmail(user.email!))),
    ),
  );
  return {
    sharedWithMe: sharedWithMe.length,
    sharedByMe: sharedByMe.length,
    pendingInvites: states.reduce(
      (n, s) =>
        n +
        s.invites.filter(
          (i) => i.status === 'pending' && user.email && i.email === normalizeEmail(user.email),
        ).length,
      0,
    ),
    unresolvedComments: states.reduce((n, s) => n + commentSummary(s).unresolved, 0),
    libraries: libraries.length,
    libraryItems: libraries.reduce((n, l) => n + l.itemCount, 0),
  };
};

/** Fonts a document's type layers reference. */
export const documentFonts = (
  layers: { text?: { fontFamily?: string | undefined } | null | undefined }[],
) =>
  [
    ...new Set(layers.map((l) => l.text?.fontFamily?.trim()).filter((f): f is string => !!f)),
  ].sort();

export function fontSyncStatus(used: string[], available: string[], activated: string[]) {
  const availableSet = new Set(available.map((f) => f.toLowerCase()));
  const activatedSet = new Set(activated.map((f) => f.toLowerCase()));
  return used.map((family) => ({
    family,
    available: availableSet.has(family.toLowerCase()),
    activated: activatedSet.has(family.toLowerCase()),
    status: availableSet.has(family.toLowerCase())
      ? activatedSet.has(family.toLowerCase())
        ? ('activated' as const)
        : ('available' as const)
      : ('missing' as const),
  }));
}

export interface StockAsset {
  id: string;
  title: string;
  category: string;
  keywords: string[];
  license: string;
  attribution: string;
  width: number;
  height: number;
  colors: [string, string, string];
  motif: 'mountains' | 'waves' | 'city' | 'forest' | 'desert' | 'abstract' | 'sky' | 'texture';
}

/** Local stock catalogue: procedurally rendered server-side, royalty-free
 * within Dockflow; watermark preview until licensed on the document. */
export const STOCK_ASSETS: StockAsset[] = [
  {
    id: 'alpine-dawn',
    title: 'Alpine Dawn',
    category: 'Landscape',
    keywords: ['mountain', 'sunrise', 'alps', 'peak'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#f7c59f', '#7d5ba6', '#2d3142'],
    motif: 'mountains',
  },
  {
    id: 'coastal-waves',
    title: 'Coastal Waves',
    category: 'Landscape',
    keywords: ['ocean', 'sea', 'waves', 'beach'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#a8dadc', '#457b9d', '#1d3557'],
    motif: 'waves',
  },
  {
    id: 'city-dusk',
    title: 'City Dusk',
    category: 'Urban',
    keywords: ['city', 'skyline', 'dusk', 'buildings'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#ffb4a2', '#6d6875', '#22223b'],
    motif: 'city',
  },
  {
    id: 'pine-forest',
    title: 'Pine Forest',
    category: 'Nature',
    keywords: ['forest', 'pine', 'trees', 'mist'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#d8f3dc', '#40916c', '#1b4332'],
    motif: 'forest',
  },
  {
    id: 'desert-dunes',
    title: 'Desert Dunes',
    category: 'Landscape',
    keywords: ['desert', 'dunes', 'sand', 'minimal'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#ffe5d9', '#e5989b', '#6d6875'],
    motif: 'desert',
  },
  {
    id: 'gradient-aurora',
    title: 'Aurora Gradient',
    category: 'Abstract',
    keywords: ['gradient', 'aurora', 'abstract', 'background'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#80ffdb', '#5390d9', '#5e60ce'],
    motif: 'abstract',
  },
  {
    id: 'cloud-study',
    title: 'Cloud Study',
    category: 'Sky',
    keywords: ['sky', 'clouds', 'blue', 'calm'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#caf0f8', '#90e0ef', '#0077b6'],
    motif: 'sky',
  },
  {
    id: 'paper-texture',
    title: 'Paper Texture',
    category: 'Texture',
    keywords: ['paper', 'texture', 'grain', 'background'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2000,
    height: 2000,
    colors: ['#fefae0', '#e9edc9', '#ccd5ae'],
    motif: 'texture',
  },
  {
    id: 'slate-texture',
    title: 'Slate Texture',
    category: 'Texture',
    keywords: ['slate', 'stone', 'dark', 'texture'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2000,
    height: 2000,
    colors: ['#adb5bd', '#495057', '#212529'],
    motif: 'texture',
  },
  {
    id: 'meadow-light',
    title: 'Meadow Light',
    category: 'Nature',
    keywords: ['meadow', 'field', 'green', 'summer'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#fef9c3', '#84cc16', '#365314'],
    motif: 'forest',
  },
  {
    id: 'harbour-night',
    title: 'Harbour Night',
    category: 'Urban',
    keywords: ['harbour', 'night', 'water', 'lights'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#90e0ef', '#023e8a', '#03045e'],
    motif: 'waves',
  },
  {
    id: 'volcano-ridge',
    title: 'Volcano Ridge',
    category: 'Landscape',
    keywords: ['volcano', 'ridge', 'dramatic', 'mountain'],
    license: 'Dockflow Stock royalty-free',
    attribution: 'Dockflow Stock',
    width: 2400,
    height: 1600,
    colors: ['#ffd6a5', '#ca6702', '#370617'],
    motif: 'mountains',
  },
];

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchStock(query = '', category?: string): StockAsset[] {
  const q = fold(query.trim());
  return STOCK_ASSETS.filter((asset) => {
    if (category && fold(asset.category) !== fold(category)) return false;
    if (!q) return true;
    const haystack = fold(`${asset.title} ${asset.category} ${asset.keywords.join(' ')}`);
    return q.split(/\s+/).every((term) => haystack.includes(term));
  });
}

export const stockWatermarkPlan = (asset: StockAsset, licensed: boolean) => ({
  assetId: asset.id,
  watermark: !licensed,
  watermarkText: licensed ? null : `${asset.attribution} — preview`,
  licenseRequiredOnExport: !licensed,
  attribution: asset.attribution,
  terms: asset.license,
});

export function licenseStockAsset(
  state: CollaborationState,
  input: { id: string; assetId: string; licensedBy: string; terms: string; now?: Date | undefined },
): CollaborationState {
  if (state.licenses.some((l) => l.assetId === input.assetId)) return state;
  const now = (input.now ?? new Date()).toISOString();
  return {
    ...state,
    updatedAt: now,
    licenses: [
      ...state.licenses,
      {
        id: input.id,
        assetId: input.assetId,
        licensedBy: input.licensedBy,
        licensedAt: now,
        terms: input.terms.slice(0, 500),
        exportCount: 0,
      },
    ].slice(-100),
  };
}

/** Photoshop-on-web / mobile companion status for a viewport. */
export function responsiveStatus(widthPx: number, touch = false) {
  const width = Math.max(0, Math.floor(widthPx) || 0);
  const formFactor = width < 640 ? 'phone' : width < 1024 ? 'tablet' : 'desktop';
  return {
    formFactor,
    widthPx: width,
    touch,
    layout:
      formFactor === 'phone'
        ? 'single-column: canvas first, sections collapse, touch tool strip'
        : formFactor === 'tablet'
          ? 'canvas + collapsible inspector'
          : 'full workspace: canvas, tool strip and inspector',
    commentPins: true,
    coEditing: formFactor !== 'phone' ? 'presence + lock' : 'presence, lock and comments',
    offlineCache: true,
  };
}
