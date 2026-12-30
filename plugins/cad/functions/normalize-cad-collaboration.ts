import type {
  CadActivityEntry,
  CadCollaborationState,
  CadComment,
  CadCommentReply,
  CadCommentTargetKind,
} from './collaboration';
import { role } from './collaboration-role';
import { str } from './collaboration-str';
import { emptyCadCollaboration } from './empty-cad-collaboration';
import { extractCadMentions } from './extract-cad-mentions';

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
