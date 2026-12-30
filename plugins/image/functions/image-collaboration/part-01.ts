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

/** One delivered @mention: created when a comment/reply names a
 * participant, read only by its recipient (never broadcast in the
 * public collaboration state). */
export interface MentionNotification {
  id: string;
  recipientId: string;
  recipientEmail: string | null;
  commentId: string;
  replyId: string | null;
  authorId: string;
  authorName: string;
  excerpt: string;
  createdAt: string;
  readAt: string | null;
}

/** Remote selection outline as canvas fractions (0..1), resize-proof
 * like comment pins; normalised by normalizePresenceRect. */
export interface PresenceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PresenceEntry {
  userId: string;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
  selectionLabel: string | null;
  /** Remote selection outline rect; null when nothing is selected. */
  selection: PresenceRect | null;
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
  notifications: MentionNotification[];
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

export const clamp01 = (n: unknown, fallback = 0.5) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
/** Junk-tolerant presence rect: finite numbers only, clamped inside the
 * canvas (x+width and y+height never exceed 1); anything else is null. */
export function normalizePresenceRect(v: unknown): PresenceRect | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const nums = [r.x, r.y, r.width, r.height];
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const x = clamp01(r.x as number, 0);
  const y = clamp01(r.y as number, 0);
  const width = Math.min(clamp01(r.width as number, 0), 1 - x);
  const height = Math.min(clamp01(r.height as number, 0), 1 - y);
  const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
  return width > 0 && height > 0
    ? { x: round6(x), y: round6(y), width: round6(width), height: round6(height) }
    : null;
}

export const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');
export const iso = (v: unknown, fallback: string) =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : fallback;
export const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const isEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(email));

export function extractMentions(body: string): string[] {
  const found = new Set<string>();
  for (const match of body.matchAll(/@([\w.+-]+(?:@[\w-]+\.[\w.]+)?)/g)) {
    const mention = (match[1] ?? '').toLowerCase();
    if (mention.length >= 2) found.add(mention);
  }
  return [...found].slice(0, 20);
}

export const PRESENCE_COLORS = [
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
  return PRESENCE_COLORS[hash % PRESENCE_COLORS.length] ?? '#e5484d';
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
    notifications: [],
    presence: [],
    lock: null,
    versions: [],
    libraries: [],
    licenses: [],
    activatedFonts: [],
    sync: { lastSyncedAt: null, offline: false, queuedOps: [] },
  };
}

export const inviteRoles: InviteRole[] = ['viewer', 'commenter', 'editor'];
export const asInviteRole = (v: unknown): InviteRole =>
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
    notifications: arr<Record<string, unknown>>(r.notifications)
      .filter(
        (n) =>
          n !== null &&
          typeof n === 'object' &&
          str(n.id, 160) &&
          str(n.recipientId, 80) &&
          str(n.commentId, 80),
      )
      .slice(-500)
      .map((n) => ({
        id: str(n.id, 160),
        recipientId: str(n.recipientId, 80),
        recipientEmail:
          typeof n.recipientEmail === 'string' && isEmail(n.recipientEmail)
            ? normalizeEmail(n.recipientEmail)
            : null,
        commentId: str(n.commentId, 80),
        replyId: typeof n.replyId === 'string' ? n.replyId.slice(0, 80) : null,
        authorId: str(n.authorId, 80),
        authorName: str(n.authorName, 100) || 'Guest',
        excerpt: str(n.excerpt, 200),
        createdAt: iso(n.createdAt, now),
        readAt: typeof n.readAt === 'string' ? iso(n.readAt, now) : null,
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
        selection: normalizePresenceRect(p.selection),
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
  // Highest accepted role wins: a user invited first as viewer and
  // later as editor (or matched by both id and email) must not be
  // pinned to whichever invite happens to be first in the list.
  const rank: Record<InviteRole, number> = { viewer: 1, commenter: 2, editor: 3 };
  let best: InviteRole | null = null;
  for (const invite of state.invites) {
    if (invite.status !== 'accepted') continue;
    if (invite.userId !== user.id && (email === null || invite.email !== email)) continue;
    if (best === null || rank[invite.role] > rank[best]) best = invite.role;
  }
  return best;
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

/** Guest commenting (row 64): a share link only accepts unauthenticated
 * comments when the owner explicitly enabled allowGuestComment on it.
 * A commenter-role link without that flag still works for signed-in
 * redeem, but never silently becomes an unauthenticated write path. */
export const guestCommentLink = (
  state: CollaborationState,
  tokenHash: string,
  now = new Date(),
) => {
  const link = redeemableLink(state, tokenHash, now);
  return link?.allowGuestComment ? link : null;
};

export const guestAuthorId = (linkId: string) => `guest:${linkId}`;
/** Per-link cap so a leaked guest link cannot flood out real comments
 * (the global list keeps only the newest 500). */
export const GUEST_COMMENT_LIMIT = 100;

const guestDisplayName = (name: string) => {
  const trimmed = name.trim().slice(0, 92);
  if (!trimmed) throw new Error('Guest name is required');
  return `${trimmed} (guest)`;
};

export function addGuestComment(
  state: CollaborationState,
  input: {
    tokenHash: string;
    id: string;
    guestName: string;
    x: number;
    y: number;
    layerId?: string | null;
    body: string;
    now?: Date | undefined;
  },
): CollaborationState {
  const now = input.now ?? new Date();
  const link = guestCommentLink(state, input.tokenHash, now);
  if (!link) throw new Error('Guest commenting is not enabled for this link');
  const authorId = guestAuthorId(link.id);
  if (state.comments.filter((c) => c.authorId === authorId).length >= GUEST_COMMENT_LIMIT) {
    throw new Error('Guest comment limit reached for this link');
  }
  return addComment(state, {
    id: input.id,
    authorId,
    authorName: guestDisplayName(input.guestName),
    x: input.x,
    y: input.y,
    layerId: input.layerId ?? null,
    body: input.body,
    now,
  });
}
