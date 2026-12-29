/**
 * CAD collaboration engine (Fusion parity §1): roles/permissions,
 * shares, share links, pinned comments with markup + mentions,
 * presence, activity, check-out lock and the offline op queue.
 * Pure and junk-tolerant: the server persists one normalised state
 * per design in a hidden row; the panel renders the same shapes.
 */

export type CadCollabRole = 'view' | 'comment' | 'edit' | 'admin';
export const CAD_COLLAB_ROLES: CadCollabRole[] = ['view', 'comment', 'edit', 'admin'];

const ROLE_RANK: Record<CadCollabRole, number> = { view: 0, comment: 1, edit: 2, admin: 3 };

export function cadRoleAtLeast(role: CadCollabRole | null, needed: CadCollabRole): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK[needed];
}

export interface CadCollabPermissions {
  view: boolean;
  comment: boolean;
  edit: boolean;
  share: boolean;
  lock: boolean;
}

export function cadRolePermissions(role: CadCollabRole | null): CadCollabPermissions {
  return {
    view: cadRoleAtLeast(role, 'view'),
    comment: cadRoleAtLeast(role, 'comment'),
    edit: cadRoleAtLeast(role, 'edit'),
    share: cadRoleAtLeast(role, 'admin'),
    lock: cadRoleAtLeast(role, 'edit'),
  };
}

export interface CadShare {
  email: string;
  userId: string | null;
  role: CadCollabRole;
  invitedBy: string;
  invitedAt: string;
}

export interface CadShareLink {
  id: string;
  tokenHash: string;
  role: 'view' | 'comment';
  isPublic: boolean;
  passwordSalt: string | null;
  passwordHash: string | null;
  expiresAt: string | null;
  createdBy: string;
  createdAt: string;
  revokedAt: string | null;
}

export type CadCommentTargetKind = 'design' | 'component' | 'face' | 'edge';

export interface CadMarkupStroke {
  points: { x: number; y: number }[];
  colour: string;
}

export interface CadCommentReply {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  mentions: string[];
  createdAt: string;
}

export interface CadComment extends CadCommentReply {
  target: { kind: CadCommentTargetKind; id: string; label: string };
  markup: CadMarkupStroke[];
  replies: CadCommentReply[];
  resolved: boolean;
  resolvedBy: string | null;
}

export interface CadActivityEntry {
  id: string;
  kind: 'share' | 'link' | 'comment' | 'lock' | 'save' | 'version' | 'job' | 'offline-sync';
  actorName: string;
  summary: string;
  createdAt: string;
}

export interface CadCollabLock {
  userId: string;
  userName: string;
  acquiredAt: string;
  expiresAt: string;
}

export interface CadCollaborationState {
  designId: number;
  ownerId: string;
  ownerName: string;
  shares: CadShare[];
  links: CadShareLink[];
  comments: CadComment[];
  activity: CadActivityEntry[];
  lock: CadCollabLock | null;
  updatedAt: string;
}

export const CAD_COLLAB_PREFIX = '__collab__:';
export const cadCollabRowName = (designId: number) => `${CAD_COLLAB_PREFIX}${designId}`;
export const isCadCollabRowName = (name: string) => name.startsWith(CAD_COLLAB_PREFIX);
export function parseCadCollabRowName(name: string): number | null {
  if (!isCadCollabRowName(name)) return null;
  const id = Number(name.slice(CAD_COLLAB_PREFIX.length));
  return Number.isInteger(id) && id > 0 ? id : null;
}

const str = (v: unknown, max = 500): string => (typeof v === 'string' ? v.slice(0, max) : '');
const role = (v: unknown): CadCollabRole =>
  CAD_COLLAB_ROLES.includes(v as CadCollabRole) ? (v as CadCollabRole) : 'view';

/** `@name` / `@email` mentions, lower-cased, de-duplicated. */
export function extractCadMentions(body: string): string[] {
  const found = body.match(/@[\w.+-]+(?:@[\w-]+(?:\.[\w-]+)+)?/g) ?? [];
  return [...new Set(found.map((m) => m.slice(1).toLowerCase()))].slice(0, 20);
}

function normalizeReply(raw: unknown): CadCommentReply | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!str(r.id) || !str(r.body)) return null;
  return {
    id: str(r.id, 64),
    authorId: str(r.authorId, 128),
    authorName: str(r.authorName, 200) || 'Unknown',
    body: str(r.body, 4000),
    mentions: extractCadMentions(str(r.body, 4000)),
    createdAt: str(r.createdAt, 64) || new Date(0).toISOString(),
  };
}

export function emptyCadCollaboration(
  designId: number,
  ownerId: string,
  ownerName: string,
): CadCollaborationState {
  return {
    designId,
    ownerId,
    ownerName,
    shares: [],
    links: [],
    comments: [],
    activity: [],
    lock: null,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeCadCollaboration(
  raw: unknown,
  fallback: { designId: number; ownerId: string; ownerName: string },
): CadCollaborationState {
  const base = emptyCadCollaboration(fallback.designId, fallback.ownerId, fallback.ownerName);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const shares = (Array.isArray(r.shares) ? r.shares : [])
    .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object')
    .filter((s) => str(s.email).includes('@'))
    .slice(0, 100)
    .map((s) => ({
      email: str(s.email, 320).toLowerCase(),
      userId: str(s.userId, 128) || null,
      role: role(s.role),
      invitedBy: str(s.invitedBy, 200),
      invitedAt: str(s.invitedAt, 64),
    }));
  const links = (Array.isArray(r.links) ? r.links : [])
    .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    .filter((l) => str(l.id) && str(l.tokenHash))
    .slice(0, 50)
    .map((l) => ({
      id: str(l.id, 64),
      tokenHash: str(l.tokenHash, 128),
      role: l.role === 'comment' ? ('comment' as const) : ('view' as const),
      isPublic: l.isPublic === true,
      passwordSalt: str(l.passwordSalt, 64) || null,
      passwordHash: str(l.passwordHash, 128) || null,
      expiresAt: str(l.expiresAt, 64) || null,
      createdBy: str(l.createdBy, 200),
      createdAt: str(l.createdAt, 64),
      revokedAt: str(l.revokedAt, 64) || null,
    }));
  const comments = (Array.isArray(r.comments) ? r.comments : [])
    .map((c) => {
      const reply = normalizeReply(c);
      if (!reply || !c || typeof c !== 'object') return null;
      const rec = c as Record<string, unknown>;
      const target = (rec.target ?? {}) as Record<string, unknown>;
      const kind = ['component', 'face', 'edge'].includes(str(target.kind))
        ? (str(target.kind) as CadCommentTargetKind)
        : 'design';
      const markup = (Array.isArray(rec.markup) ? rec.markup : [])
        .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object')
        .slice(0, 50)
        .map((s) => ({
          colour: str(s.colour, 32) || '#e11d48',
          points: (Array.isArray(s.points) ? s.points : [])
            .filter(
              (p): p is { x: number; y: number } =>
                !!p &&
                typeof p === 'object' &&
                Number.isFinite((p as { x: unknown }).x) &&
                Number.isFinite((p as { y: unknown }).y),
            )
            .slice(0, 500)
            .map((p) => ({
              x: Math.min(1, Math.max(0, p.x)),
              y: Math.min(1, Math.max(0, p.y)),
            })),
        }))
        .filter((s) => s.points.length > 1);
      return {
        ...reply,
        target: { kind, id: str(target.id, 200), label: str(target.label, 200) },
        markup,
        replies: (Array.isArray(rec.replies) ? rec.replies : [])
          .map(normalizeReply)
          .filter((x): x is CadCommentReply => x !== null)
          .slice(0, 200),
        resolved: rec.resolved === true,
        resolvedBy: str(rec.resolvedBy, 200) || null,
      } satisfies CadComment;
    })
    .filter((c): c is CadComment => c !== null)
    .slice(0, 500);
  const activity = (Array.isArray(r.activity) ? r.activity : [])
    .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
    .filter((a) => str(a.id) && str(a.summary))
    .slice(0, 200)
    .map((a) => ({
      id: str(a.id, 64),
      kind: ([
        'share',
        'link',
        'comment',
        'lock',
        'save',
        'version',
        'job',
        'offline-sync',
      ].includes(str(a.kind))
        ? str(a.kind)
        : 'save') as CadActivityEntry['kind'],
      actorName: str(a.actorName, 200),
      summary: str(a.summary, 500),
      createdAt: str(a.createdAt, 64),
    }));
  const lockRaw = (r.lock ?? null) as Record<string, unknown> | null;
  const lock =
    lockRaw && str(lockRaw.userId) && str(lockRaw.expiresAt)
      ? {
          userId: str(lockRaw.userId, 128),
          userName: str(lockRaw.userName, 200),
          acquiredAt: str(lockRaw.acquiredAt, 64),
          expiresAt: str(lockRaw.expiresAt, 64),
        }
      : null;
  return {
    designId: fallback.designId,
    ownerId: fallback.ownerId,
    ownerName: str(r.ownerName, 200) || fallback.ownerName,
    shares,
    links,
    comments,
    activity,
    lock,
    updatedAt: str(r.updatedAt, 64) || base.updatedAt,
  };
}

/** Effective role for an account: owner is admin, else the share, else null. */
export function cadCollabRoleFor(
  state: CadCollaborationState,
  user: { id: string; email?: string | null },
): CadCollabRole | null {
  if (user.id === state.ownerId) return 'admin';
  const email = user.email?.toLowerCase();
  const share = state.shares.find(
    (s) => s.userId === user.id || (email !== undefined && s.email === email),
  );
  return share?.role ?? null;
}

export type CadLinkVerdict =
  | { ok: true; link: CadShareLink }
  | { ok: false; reason: 'not-found' | 'revoked' | 'expired' | 'password' };

/** Validate a presented link token hash (+ password hash when set). */
export function cadLinkVerdict(
  state: CadCollaborationState,
  tokenHash: string,
  passwordHash: ((salt: string) => string) | null,
  now = new Date(),
): CadLinkVerdict {
  const link = state.links.find((l) => l.tokenHash === tokenHash);
  if (!link) return { ok: false, reason: 'not-found' };
  if (link.revokedAt) return { ok: false, reason: 'revoked' };
  if (link.expiresAt && new Date(link.expiresAt).getTime() <= now.getTime()) {
    return { ok: false, reason: 'expired' };
  }
  if (link.passwordHash) {
    if (
      !passwordHash ||
      !link.passwordSalt ||
      passwordHash(link.passwordSalt) !== link.passwordHash
    ) {
      return { ok: false, reason: 'password' };
    }
  }
  return { ok: true, link };
}

export function cadLockHeldByOther(
  state: CadCollaborationState,
  userId: string,
  now = new Date(),
): CadCollabLock | null {
  if (!state.lock) return null;
  if (new Date(state.lock.expiresAt).getTime() <= now.getTime()) return null;
  return state.lock.userId === userId ? null : state.lock;
}

export function appendCadActivity(
  state: CadCollaborationState,
  entry: Omit<CadActivityEntry, 'id' | 'createdAt'>,
  id: string,
): CadCollaborationState {
  return {
    ...state,
    activity: [{ ...entry, id, createdAt: new Date().toISOString() }, ...state.activity].slice(
      0,
      200,
    ),
    updatedAt: new Date().toISOString(),
  };
}

/** Deterministic author colour for presence / remote selection. */
export function cadAuthorColour(userId: string): string {
  let hash = 0;
  for (const ch of userId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 70% 45%)`;
}

export interface CadPresenceEntry {
  userId: string;
  userName: string;
  colour: string;
  activeComponent: string | null;
  selection: string[];
  lastSeenAt: string;
}

export const CAD_PRESENCE_TTL_MS = 30_000;

export function pruneCadPresence(
  entries: CadPresenceEntry[],
  now = Date.now(),
): CadPresenceEntry[] {
  return entries
    .filter((e) => now - new Date(e.lastSeenAt).getTime() <= CAD_PRESENCE_TTL_MS)
    .sort((a, b) => a.userName.localeCompare(b.userName));
}

export interface CadOfflineOp {
  id: string;
  kind: 'comment' | 'save';
  baseUpdatedAt: string;
  queuedAt: string;
  body?: string;
  target?: CadComment['target'];
  document?: unknown;
  name?: string;
}

/**
 * Decide an offline sync: ops made against the current base apply in
 * order; a save whose base is stale conflicts (and blocks later saves,
 * since they were made on top of it), comments always apply.
 */
export function planCadOfflineSync(
  ops: CadOfflineOp[],
  currentUpdatedAt: string,
): { apply: CadOfflineOp[]; conflicts: CadOfflineOp[] } {
  const apply: CadOfflineOp[] = [];
  const conflicts: CadOfflineOp[] = [];
  let saveBlocked = false;
  for (const op of ops) {
    if (op.kind === 'comment') {
      apply.push(op);
    } else if (!saveBlocked && op.baseUpdatedAt === currentUpdatedAt) {
      apply.push(op);
    } else {
      saveBlocked = true;
      conflicts.push(op);
    }
  }
  return { apply, conflicts };
}

/** Mention notifications for one account across comments + replies. */
export function cadMentionNotifications(
  state: CadCollaborationState,
  user: { id: string; email?: string | null; name?: string | null },
): { commentId: string; authorName: string; body: string; createdAt: string }[] {
  const handles = new Set(
    [user.email?.toLowerCase(), user.name?.toLowerCase().replace(/\s+/g, '')].filter(
      (h): h is string => !!h,
    ),
  );
  const out: { commentId: string; authorName: string; body: string; createdAt: string }[] = [];
  for (const comment of state.comments) {
    for (const item of [comment, ...comment.replies]) {
      if (item.authorId === user.id) continue;
      if (item.mentions.some((m) => handles.has(m))) {
        out.push({
          commentId: comment.id,
          authorName: item.authorName,
          body: item.body,
          createdAt: item.createdAt,
        });
      }
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
