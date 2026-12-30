import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { user } from '@dockflow/client/db/auth-schema';
import { cadDesigns } from '@dockflow/client/db/schema';
import { appendCadActivity } from '@dockflow/client/lib/cad/append-cad-activity';
import { cadAuthorColour } from '@dockflow/client/lib/cad/cad-author-colour';
import { cadCollabRoleFor } from '@dockflow/client/lib/cad/cad-collab-role-for';
import { cadCollabRowName } from '@dockflow/client/lib/cad/cad-collab-row-name';
import { cadDesignThumbnailSvg } from '@dockflow/client/lib/cad/cad-design-thumbnail-svg';
import { cadLinkVerdict } from '@dockflow/client/lib/cad/cad-link-verdict';
import { cadLockHeldByOther } from '@dockflow/client/lib/cad/cad-lock-held-by-other';
import { cadMentionNotifications } from '@dockflow/client/lib/cad/cad-mention-notifications';
import { cadRoleAtLeast } from '@dockflow/client/lib/cad/cad-role-at-least';
import { cadRolePermissions } from '@dockflow/client/lib/cad/cad-role-permissions';
import {
  CAD_COLLAB_PREFIX,
  type CadCollaborationState,
  type CadCollabRole,
  type CadComment,
  type CadOfflineOp,
  type CadPresenceEntry,
} from '@dockflow/client/lib/cad/collaboration';
import { extractCadMentions } from '@dockflow/client/lib/cad/extract-cad-mentions';
import { isCadCollabRowName } from '@dockflow/client/lib/cad/is-cad-collab-row-name';
import { isCadVersionRowName } from '@dockflow/client/lib/cad/is-cad-version-row-name';
import { normalizeCadCollaboration } from '@dockflow/client/lib/cad/normalize-cad-collaboration';
import { parseCadCollabRowName } from '@dockflow/client/lib/cad/parse-cad-collab-row-name';
import { planCadOfflineSync } from '@dockflow/client/lib/cad/plan-cad-offline-sync';
import { pruneCadPresence } from '@dockflow/client/lib/cad/prune-cad-presence';
import type { CadDesign } from '@dockflow/client/lib/cad-types';
import { TRPCError } from '@trpc/server';
import { eq, like } from 'drizzle-orm';
import { z } from 'zod';
import { designInput } from './cad-input';
import { snapshotCadVersion } from './cad-versioning';
import { protectedProcedure, publicProcedure, requireDb, t } from './procedure';
import { requireTupleCursor } from './require-keyset-cursor';
import { sortedKeysetPage } from './sorted-keyset-page';
import { runWithRlsContext } from './workspace-rls';

/**
 * Collaboration procedures (Fusion parity §1): share by email with
 * view/comment/edit/admin roles, expiring/password/public share
 * links (tokens + passwords stored only as hashes), presence with
 * remote selection, comments pinned to faces/edges/components with
 * threaded replies, @mentions and markup, activity feed, exclusive
 * check-out lock and offline-queue sync with conflict surfacing.
 * State is a hidden `__collab__:<designId>` row under the owner.
 * Auto-exposed as MCP tools (dockflow_cad_collaboration_*).
 */

type Row = typeof cadDesigns.$inferSelect;
export interface CadActor {
  id: string;
  name?: string | null;
  email?: string | null;
}
const actorName = (a: CadActor) => a.name?.trim() || a.email?.trim() || a.id;
const hash = (value: string) => createHash('sha256').update(value).digest('hex');

async function designRow(id: number): Promise<Row | null> {
  const db = requireDb();
  const [row] = await db.select().from(cadDesigns).where(eq(cadDesigns.id, id)).limit(1);
  if (!row || isCadVersionRowName(row.name) || isCadCollabRowName(row.name)) return null;
  return row;
}

async function collabRow(designId: number): Promise<Row | null> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(cadDesigns)
    .where(eq(cadDesigns.name, cadCollabRowName(designId)))
    .limit(1);
  return row ?? null;
}

async function loadState(row: Row, ownerName: string): Promise<CadCollaborationState> {
  const stored = await collabRow(row.id);
  return normalizeCadCollaboration(stored?.document, {
    designId: row.id,
    ownerId: row.userId,
    ownerName,
  });
}

async function saveState(state: CadCollaborationState): Promise<CadCollaborationState> {
  const db = requireDb();
  const next = normalizeCadCollaboration(
    { ...state, updatedAt: new Date().toISOString() },
    { designId: state.designId, ownerId: state.ownerId, ownerName: state.ownerName },
  );
  const existing = await collabRow(state.designId);
  if (existing) {
    await db
      .update(cadDesigns)
      .set({ document: next, updatedAt: new Date() })
      .where(eq(cadDesigns.id, existing.id));
  } else {
    await db.insert(cadDesigns).values({
      userId: state.ownerId,
      name: cadCollabRowName(state.designId),
      document: next,
    });
  }
  return next;
}

export interface CadDesignAccess {
  row: Row;
  role: CadCollabRole;
  state: CadCollaborationState;
}

/** Resolve owner-or-shared access; no access reads as not-found. */
export async function resolveCadDesignAccess(
  actor: CadActor,
  id: number,
): Promise<CadDesignAccess> {
  const row = await designRow(id);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
  const state = await loadState(row, actor.id === row.userId ? actorName(actor) : 'Owner');
  const role = cadCollabRoleFor(state, actor);
  if (!role) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
  return { row, role, state };
}

function requireRole(access: CadDesignAccess, needed: CadCollabRole, what: string) {
  if (!cadRoleAtLeast(access.role, needed)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `Your role (${access.role}) does not allow ${what}`,
    });
  }
}

/** Edit-role + check-out-lock gate shared by cad.save and offline sync. */
export function assertCadCanSave(access: CadDesignAccess, actor: CadActor) {
  requireRole(access, 'edit', 'editing this design');
  const held = cadLockHeldByOther(access.state, actor.id);
  if (held) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: `Design is checked out by ${held.userName} until ${held.expiresAt}`,
    });
  }
}

export async function recordCadSaveActivity(
  access: CadDesignAccess,
  actor: CadActor,
): Promise<void> {
  if (!(await collabRow(access.row.id))) return;
  await saveState(
    appendCadActivity(
      access.state,
      { kind: 'save', actorName: actorName(actor), summary: `Saved “${access.row.name}”` },
      randomUUID(),
    ),
  );
}

const presence = new Map<number, Map<string, CadPresenceEntry>>();

const roleInput = z.enum(['view', 'comment', 'edit', 'admin']);
const targetInput = z.object({
  kind: z.enum(['design', 'component', 'face', 'edge']),
  id: z.string().max(200).default(''),
  label: z.string().max(200).default(''),
});
const markupInput = z
  .array(
    z.object({
      colour: z.string().max(32).default('#e11d48'),
      points: z
        .array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }))
        .min(2)
        .max(500),
    }),
  )
  .max(50)
  .default([]);

function publicState(state: CadCollaborationState, role: CadCollabRole, designUpdatedAt?: string) {
  return {
    designId: state.designId,
    designUpdatedAt: designUpdatedAt ?? null,
    ownerName: state.ownerName,
    role,
    permissions: cadRolePermissions(role),
    shares: state.shares,
    links: state.links.map(({ tokenHash: _t, passwordSalt: _s, passwordHash, ...link }) => ({
      ...link,
      hasPassword: passwordHash !== null,
    })),
    comments: state.comments,
    activity: state.activity,
    lock: state.lock,
    guestAccess:
      'Guests with a public link can view a read-only summary without an account; ' +
      'they cannot open the editable document, comment, or download the design.',
  };
}

export const cadCollaborationRouter = t.router({
  state: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      if (access.role === 'admin' && !(await collabRow(input.id))) {
        await saveState(access.state);
      }
      return publicState(access.state, access.role, access.row.updatedAt.toISOString());
    }),

  sharedWithMe: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(cadDesigns)
        .where(like(cadDesigns.name, `${CAD_COLLAB_PREFIX}%`));
      const out: {
        id: number;
        name: string;
        ownerName: string;
        role: CadCollabRole;
        updatedAt: string;
      }[] = [];
      for (const stored of rows) {
        const designId = parseCadCollabRowName(stored.name);
        if (designId === null || stored.userId === ctx.session.user.id) continue;
        const row = await designRow(designId);
        if (!row) continue;
        const state = normalizeCadCollaboration(stored.document, {
          designId,
          ownerId: row.userId,
          ownerName: 'Owner',
        });
        const role = cadCollabRoleFor(state, ctx.session.user);
        if (role) {
          out.push({
            id: row.id,
            name: row.name,
            ownerName: state.ownerName,
            role,
            updatedAt: row.updatedAt.toISOString(),
          });
        }
      }
      out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
      return sortedKeysetPage(out, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'desc',
        keyOf: (row) => ({ key: row.updatedAt, id: String(row.id).padStart(20, '0') }),
      });
    }),

  share: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        email: z.string().trim().email().max(320),
        role: roleInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'admin', 'sharing this design');
      const email = input.email.toLowerCase();
      if (email === ctx.session.user.email?.toLowerCase()) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'You already own this design' });
      }
      const db = requireDb();
      const [invitee] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);
      const shares = access.state.shares.filter((s) => s.email !== email);
      shares.push({
        email,
        userId: invitee?.id ?? null,
        role: input.role,
        invitedBy: actorName(ctx.session.user),
        invitedAt: new Date().toISOString(),
      });
      const next = await saveState(
        appendCadActivity(
          { ...access.state, shares },
          {
            kind: 'share',
            actorName: actorName(ctx.session.user),
            summary: `Shared with ${email} (${input.role}${invitee ? '' : ', pending account'})`,
          },
          randomUUID(),
        ),
      );
      return publicState(next, access.role);
    }),

  setShareRole: protectedProcedure
    .input(z.object({ id: z.number().int(), email: z.string().max(320), role: roleInput }))
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'admin', 'changing share roles');
      const email = input.email.toLowerCase();
      if (!access.state.shares.some((s) => s.email === email)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Share not found' });
      }
      const next = await saveState({
        ...access.state,
        shares: access.state.shares.map((s) =>
          s.email === email ? { ...s, role: input.role } : s,
        ),
      });
      return publicState(next, access.role);
    }),

  revokeShare: protectedProcedure
    .input(z.object({ id: z.number().int(), email: z.string().max(320) }))
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'admin', 'revoking shares');
      const email = input.email.toLowerCase();
      const next = await saveState(
        appendCadActivity(
          { ...access.state, shares: access.state.shares.filter((s) => s.email !== email) },
          {
            kind: 'share',
            actorName: actorName(ctx.session.user),
            summary: `Revoked access for ${email}`,
          },
          randomUUID(),
        ),
      );
      return publicState(next, access.role);
    }),

  createLink: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        role: z.enum(['view', 'comment']).default('view'),
        isPublic: z.boolean().default(false),
        expiresInDays: z.number().int().min(1).max(365).optional(),
        password: z.string().min(4).max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'admin', 'creating share links');
      const token = randomBytes(32).toString('base64url');
      const salt = input.password ? randomBytes(16).toString('hex') : null;
      const link = {
        id: randomUUID(),
        tokenHash: hash(token),
        role: input.isPublic ? ('view' as const) : input.role,
        isPublic: input.isPublic,
        passwordSalt: salt,
        passwordHash: input.password && salt ? hash(`${salt}:${input.password}`) : null,
        expiresAt: input.expiresInDays
          ? new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString()
          : null,
        createdBy: actorName(ctx.session.user),
        createdAt: new Date().toISOString(),
        revokedAt: null,
      };
      await saveState(
        appendCadActivity(
          { ...access.state, links: [...access.state.links, link] },
          {
            kind: 'link',
            actorName: actorName(ctx.session.user),
            summary: `Created ${input.isPublic ? 'public view' : input.role} link${
              input.expiresInDays ? ` expiring in ${input.expiresInDays}d` : ''
            }${input.password ? ' (password)' : ''}`,
          },
          randomUUID(),
        ),
      );
      return { linkId: link.id, token, path: `/cad/share/${input.id}/${token}` };
    }),

  revokeLink: protectedProcedure
    .input(z.object({ id: z.number().int(), linkId: z.string().max(64) }))
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'admin', 'revoking share links');
      const next = await saveState({
        ...access.state,
        links: access.state.links.map((l) =>
          l.id === input.linkId ? { ...l, revokedAt: new Date().toISOString() } : l,
        ),
      });
      return publicState(next, access.role);
    }),

  /** Public/guest link opening: read-only summary, never the document. */
  openLink: publicProcedure
    .input(
      z.object({
        id: z.number().int(),
        token: z.string().min(10).max(200),
        password: z.string().max(200).optional(),
      }),
    )
    .query(async ({ input }) =>
      // Guest RLS principal: only the token hash reaches Postgres;
      // cad_designs_share_select admits exactly this design's rows
      // when the link is live. Password verdict below still gates
      // what the guest surface returns.
      runWithRlsContext({ shareTokenHash: hash(input.token) }, async () => {
        const row = await designRow(input.id);
        if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
        const state = await loadState(row, 'Owner');
        const verdict = cadLinkVerdict(
          state,
          hash(input.token),
          input.password ? (salt) => hash(`${salt}:${input.password}`) : null,
        );
        if (!verdict.ok) {
          throw new TRPCError({
            code: verdict.reason === 'password' ? 'UNAUTHORIZED' : 'NOT_FOUND',
            message:
              verdict.reason === 'password'
                ? 'This link needs its password'
                : `Share link is ${verdict.reason}`,
          });
        }
        const design = row.document as CadDesign;
        return {
          name: row.name,
          ownerName: state.ownerName,
          role: verdict.link.role,
          isPublic: verdict.link.isPublic,
          guest: true,
          updatedAt: row.updatedAt.toISOString(),
          featureCount: design?.features?.length ?? 0,
          componentCount: design?.components?.length ?? 0,
          thumbnailSvg: cadDesignThumbnailSvg(
            design ?? { version: 1, units: 'mm', features: [] },
            row.name,
          ),
          comments: state.comments.map((c) => ({
            authorName: c.authorName,
            body: c.body,
            target: c.target,
            resolved: c.resolved,
            createdAt: c.createdAt,
          })),
        };
      }),
    ),
  presence: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        activeComponent: z.string().max(200).nullable().default(null),
        selection: z.array(z.string().max(200)).max(50).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      const room = presence.get(input.id) ?? new Map<string, CadPresenceEntry>();
      room.set(ctx.session.user.id, {
        userId: ctx.session.user.id,
        userName: actorName(ctx.session.user),
        colour: cadAuthorColour(ctx.session.user.id),
        activeComponent: input.activeComponent,
        selection: input.selection,
        lastSeenAt: new Date().toISOString(),
      });
      const live = pruneCadPresence([...room.values()]);
      presence.set(input.id, new Map(live.map((e) => [e.userId, e])));
      return { role: access.role, presence: live };
    }),

  commentAdd: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        body: z.string().trim().min(1).max(4000),
        target: targetInput.default({ kind: 'design', id: '', label: '' }),
        markup: markupInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'comment', 'commenting');
      const comment: CadComment = {
        id: randomUUID(),
        authorId: ctx.session.user.id,
        authorName: actorName(ctx.session.user),
        body: input.body,
        mentions: extractCadMentions(input.body),
        createdAt: new Date().toISOString(),
        target: input.target,
        markup: input.markup,
        replies: [],
        resolved: false,
        resolvedBy: null,
      };
      const next = await saveState(
        appendCadActivity(
          { ...access.state, comments: [...access.state.comments, comment] },
          {
            kind: 'comment',
            actorName: comment.authorName,
            summary: `Commented on ${input.target.label || input.target.kind}${
              comment.mentions.length ? ` (mentions ${comment.mentions.join(', ')})` : ''
            }`,
          },
          randomUUID(),
        ),
      );
      return publicState(next, access.role);
    }),

  commentReply: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        commentId: z.string().max(64),
        body: z.string().trim().min(1).max(4000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'comment', 'replying');
      if (!access.state.comments.some((c) => c.id === input.commentId)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      }
      const reply = {
        id: randomUUID(),
        authorId: ctx.session.user.id,
        authorName: actorName(ctx.session.user),
        body: input.body,
        mentions: extractCadMentions(input.body),
        createdAt: new Date().toISOString(),
      };
      const next = await saveState({
        ...access.state,
        comments: access.state.comments.map((c) =>
          c.id === input.commentId ? { ...c, replies: [...c.replies, reply] } : c,
        ),
      });
      return publicState(next, access.role);
    }),

  commentResolve: protectedProcedure
    .input(z.object({ id: z.number().int(), commentId: z.string().max(64), resolved: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'comment', 'resolving comments');
      const next = await saveState({
        ...access.state,
        comments: access.state.comments.map((c) =>
          c.id === input.commentId
            ? {
                ...c,
                resolved: input.resolved,
                resolvedBy: input.resolved ? actorName(ctx.session.user) : null,
              }
            : c,
        ),
      });
      return publicState(next, access.role);
    }),

  commentDelete: protectedProcedure
    .input(z.object({ id: z.number().int(), commentId: z.string().max(64) }))
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      const comment = access.state.comments.find((c) => c.id === input.commentId);
      if (!comment) throw new TRPCError({ code: 'NOT_FOUND', message: 'Comment not found' });
      if (comment.authorId !== ctx.session.user.id)
        requireRole(access, 'admin', 'deleting others’ comments');
      const next = await saveState({
        ...access.state,
        comments: access.state.comments.filter((c) => c.id !== input.commentId),
      });
      return publicState(next, access.role);
    }),

  notifications: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(cadDesigns)
        .where(like(cadDesigns.name, `${CAD_COLLAB_PREFIX}%`));
      const out: {
        designId: number;
        commentId: string;
        authorName: string;
        body: string;
        createdAt: string;
      }[] = [];
      for (const stored of rows) {
        const designId = parseCadCollabRowName(stored.name);
        if (designId === null) continue;
        const state = normalizeCadCollaboration(stored.document, {
          designId,
          ownerId: stored.userId,
          ownerName: 'Owner',
        });
        if (!cadCollabRoleFor(state, ctx.session.user)) continue;
        for (const n of cadMentionNotifications(state, ctx.session.user)) {
          out.push({ designId, ...n });
        }
      }
      out.sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt) ||
          `${b.designId}:${b.commentId}`.localeCompare(`${a.designId}:${a.commentId}`),
      );
      return sortedKeysetPage(out, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'desc',
        keyOf: (row) => ({ key: row.createdAt, id: `${row.designId}:${row.commentId}` }),
      });
    }),

  lockAcquire: protectedProcedure
    .input(z.object({ id: z.number().int(), hours: z.number().min(0.1).max(72).default(8) }))
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      requireRole(access, 'edit', 'checking out this design');
      const held = cadLockHeldByOther(access.state, ctx.session.user.id);
      if (held) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: `Already checked out by ${held.userName} until ${held.expiresAt}`,
        });
      }
      const next = await saveState(
        appendCadActivity(
          {
            ...access.state,
            lock: {
              userId: ctx.session.user.id,
              userName: actorName(ctx.session.user),
              acquiredAt: new Date().toISOString(),
              expiresAt: new Date(Date.now() + input.hours * 3_600_000).toISOString(),
            },
          },
          {
            kind: 'lock',
            actorName: actorName(ctx.session.user),
            summary: `Checked out the design for ${input.hours}h`,
          },
          randomUUID(),
        ),
      );
      return publicState(next, access.role);
    }),

  lockRelease: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      if (
        access.state.lock &&
        access.state.lock.userId !== ctx.session.user.id &&
        access.role !== 'admin'
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the holder or an admin can release the lock',
        });
      }
      const next = await saveState(
        appendCadActivity(
          { ...access.state, lock: null },
          {
            kind: 'lock',
            actorName: actorName(ctx.session.user),
            summary: 'Released the check-out lock',
          },
          randomUUID(),
        ),
      );
      return publicState(next, access.role);
    }),

  offlineSync: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        ops: z
          .array(
            z.object({
              id: z.string().max(64),
              kind: z.enum(['comment', 'save']),
              baseUpdatedAt: z.string().max(64),
              queuedAt: z.string().max(64),
              body: z.string().max(4000).optional(),
              target: targetInput.optional(),
              name: z.string().trim().min(1).max(200).optional(),
              document: designInput.optional(),
            }),
          )
          .max(50),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      const plan = planCadOfflineSync(
        input.ops as CadOfflineOp[],
        access.row.updatedAt.toISOString(),
      );
      let state = access.state;
      const applied: string[] = [];
      for (const op of plan.apply) {
        if (op.kind === 'comment') {
          requireRole(access, 'comment', 'commenting');
          if (!op.body?.trim()) continue;
          state = {
            ...state,
            comments: [
              ...state.comments,
              {
                id: randomUUID(),
                authorId: ctx.session.user.id,
                authorName: actorName(ctx.session.user),
                body: op.body,
                mentions: extractCadMentions(op.body),
                createdAt: new Date().toISOString(),
                target: op.target ?? { kind: 'design', id: '', label: '' },
                markup: [],
                replies: [],
                resolved: false,
                resolvedBy: null,
              },
            ],
          };
          applied.push(op.id);
        } else {
          assertCadCanSave({ ...access, state }, ctx.session.user);
          const db = requireDb();
          const [row] = await db
            .update(cadDesigns)
            .set({
              ...(op.name ? { name: op.name } : {}),
              ...(op.document ? { document: op.document } : {}),
              updatedAt: new Date(),
            })
            .where(eq(cadDesigns.id, input.id))
            .returning();
          if (row && op.document) {
            await snapshotCadVersion(
              { id: access.row.userId, name: actorName(ctx.session.user) },
              input.id,
              row.document as CadDesign,
              { source: 'save' },
            );
          }
          applied.push(op.id);
        }
      }
      const next = await saveState(
        appendCadActivity(
          state,
          {
            kind: 'offline-sync',
            actorName: actorName(ctx.session.user),
            summary: `Offline sync: ${applied.length} applied, ${plan.conflicts.length} conflict(s)`,
          },
          randomUUID(),
        ),
      );
      return {
        applied,
        conflicts: plan.conflicts.map((op) => ({
          id: op.id,
          kind: op.kind,
          queuedAt: op.queuedAt,
          reason: 'Design changed since this edit was queued; re-open and re-apply it.',
        })),
        state: publicState(next, access.role),
      };
    }),
});
