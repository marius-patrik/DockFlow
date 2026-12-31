import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, gt, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { canInviteAtRole } from './can-invite-at-role';
import { auditEvents } from './db/audit-schema';
import { user } from './db/auth-schema';
import {
  type WorkspaceRole,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from './db/workspace-schema';
import { decodeKeysetCursor } from './decode-keyset-cursor';
import { ensureUserWorkspace } from './ensure-user-workspace';
import { eraseWorkspaceData } from './erase-workspace-data';
import { exportWorkspaceData } from './export-workspace-data';
import { generateWorkspaceInviteToken } from './generate-workspace-invite-token';
import { hasHostCapability } from './has-host-capability';
import { hashWorkspaceInviteToken } from './hash-workspace-invite-token';
import { INVITE_SIGNUP_GRANT_TTL_MS } from './invite-signup-grant';
import { inviteSignupGrantClaimDecision } from './invite-signup-grant-claim-decision';
import { isSha256 } from './is-sha256';
import { enqueueWorkspaceErasure } from './jobs/enqueue-workspace-erasure';
import { enqueueWorkspaceExport } from './jobs/enqueue-workspace-export';
import { listCapabilityGrants } from './list-capability-grants';
import { mapDbError } from './map-db-error';
import { nodePermissionCache } from './node-permissions';
import type { WorkspaceTransferPlan } from './ownership-transfer';
import { peekInviteSignupGrant } from './peek-invite-signup-grant';
import { planWorkspaceOwnershipTransfer } from './plan-workspace-ownership-transfer';
import { protectedProcedure, t } from './procedure';
import { recordInviteSignupGrant } from './record-invite-signup-grant';
import { requireDb } from './require-db';
import { resolveNodeAccess } from './resolve-node-access';
import { resolveBlobStore } from './s3-blob-store';
import { validateWorkspaceInviteInput } from './validate-workspace-invite-input';
import { workspaceErasureRefusal } from './workspace-erasure-refusal';
import { exportArtefactMaxBytes, exportArtefactsFromAudit } from './workspace-export-artefacts';
import { workspaceInviteRejection } from './workspace-invite-rejection';
import { workspaceKeysetPage } from './workspace-keyset-page';
import {
  setRlsInviteTokenHash,
  setRlsUserId,
  validateWorkspaceInput,
  workspaceRoleAtLeast,
} from './workspace-rls';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

/**
 * Workspaces + invites (TODO row 102 anyone programme, row 118
 * foundation). Any account creates workspaces and invites other
 * accounts into them — no machine-owner or first-user special case.
 * Membership is the only gate: owner/admin manage invites, members
 * read the roster. Invite tokens are single-use, expiring, hashed
 * at rest, and can never grant owner.
 */

type Db = ReturnType<typeof requireDb>;

async function membershipRole(
  db: Pick<Db, 'select'>,
  workspaceId: string,
  userId: string,
): Promise<WorkspaceRole | null> {
  const [row] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .limit(1);
  return (row?.role as WorkspaceRole | undefined) ?? null;
}

async function requireRole(
  db: Pick<Db, 'select'>,
  workspaceId: string,
  userId: string,
  minimum: WorkspaceRole,
): Promise<WorkspaceRole> {
  const role = await membershipRole(db, workspaceId, userId);
  if (!role || !workspaceRoleAtLeast(role, minimum)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `Workspace ${minimum} access required`,
    });
  }
  return role;
}

const workspaceIdInput = z.object({ workspaceId: z.string().uuid() });

/**
 * Keyset page input shared by the workspace list APIs
 * (database.md §22): caller-configurable page size, opaque cursor
 * from the previous page's `nextCursor`, never OFFSET.
 */
const keysetPageInput = {
  cursor: z.string().min(1).max(512).optional(),
  limit: z.number().int().min(1).max(100).optional(),
};

/** Malformed cursors fail closed, never restart at page one. */
function decodeWorkspaceCursor(value: string | undefined): { createdAt: Date; id: string } | null {
  if (!value) return null;
  try {
    const decoded = decodeKeysetCursor(value);
    return { createdAt: new Date(decoded.createdAt), id: decoded.id };
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
  }
}

/** Audit-tied export artefacts for one workspace, newest first. */
async function loadExportArtefacts(
  tx: Parameters<Parameters<Db['transaction']>[0]>[0],
  workspaceId: string,
) {
  const rows = await tx
    .select({ metadata: auditEvents.metadata, createdAt: auditEvents.createdAt })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.workspaceId, workspaceId),
        eq(auditEvents.action, 'workspace.exported'),
        eq(auditEvents.entityId, workspaceId),
        sql`${auditEvents.metadata} ->> 'blobSha' is not null`,
      ),
    )
    .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
    .limit(50);
  return exportArtefactsFromAudit(rows);
}

/** Postgres 23505 anywhere in the Drizzle/pg cause chain (§14 mapper). */
function isUniqueViolation(error: unknown): boolean {
  return mapDbError(error)?.sqlstate === '23505';
}

/**
 * Load an invite by token hash inside a transaction whose RLS
 * principal is the token itself, plus the workspace and inviter for
 * display. Under RLS enforcement a non-member cannot read the
 * workspace row, so name/slug are null there and the client falls
 * back to generic wording; the invite row is always exact.
 */
async function loadInviteByToken(
  tx: Parameters<Parameters<Db['transaction']>[0]>[0],
  tokenHash: string,
) {
  await setRlsInviteTokenHash(tx, tokenHash);
  const [invite] = await tx
    .select()
    .from(workspaceInvites)
    .where(eq(workspaceInvites.tokenHash, tokenHash))
    .limit(1);
  if (!invite) return null;
  const [workspace] = await tx
    .select({ name: workspaces.name, slug: workspaces.slug })
    .from(workspaces)
    .where(and(eq(workspaces.id, invite.workspaceId), isNull(workspaces.deletedAt)))
    .limit(1);
  const [inviter] = await tx
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, invite.createdBy))
    .limit(1);
  return { invite, workspace: workspace ?? null, inviterName: inviter?.name ?? null };
}

export const workspacesRouter = t.router({
  create: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(120), slug: z.string().min(1).max(80) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const validated = validateWorkspaceInput({
        ownerId: ctx.session.user.id,
        name: input.name,
        slug: input.slug,
      });
      await ensureUserWorkspace(ctx.session.user.id);
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        let workspace: typeof workspaces.$inferSelect | undefined;
        try {
          [workspace] = await tx.insert(workspaces).values(validated).returning();
        } catch (error) {
          // Live-only slug unique (§11): a trashed workspace's slug is
          // reusable, a live one's surfaces as a readable conflict.
          if (isUniqueViolation(error)) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'You already own a live workspace with this slug',
            });
          }
          throw error;
        }
        if (!workspace) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await tx.insert(workspaceMembers).values({
          workspaceId: workspace.id,
          userId: ctx.session.user.id,
          role: 'owner',
        });
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          workspaceId: workspace.id,
          action: 'workspace.created',
          entityType: 'workspace',
          entityId: workspace.id,
          metadata: { slug: workspace.slug },
          topic: 'workspace.member.changed',
          payload: { workspaceId: workspace.id, change: 'created' },
        });
        return { ...workspace, role: 'owner' as const };
      });
    }),

  list: protectedProcedure
    .input(z.object(keysetPageInput).optional())
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (created_at, id) asc (database.md
      // §22): no OFFSET, so concurrent creates cannot shift a page.
      const limit = input?.limit ?? 50;
      const cursor = decodeWorkspaceCursor(input?.cursor);
      const db = requireDb();
      const rows = await db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        return tx
          .select({
            id: workspaces.id,
            ownerId: workspaces.ownerId,
            name: workspaces.name,
            slug: workspaces.slug,
            kind: workspaces.kind,
            role: workspaceMembers.role,
            createdAt: workspaces.createdAt,
          })
          .from(workspaces)
          .innerJoin(
            workspaceMembers,
            and(
              eq(workspaceMembers.workspaceId, workspaces.id),
              eq(workspaceMembers.userId, ctx.session.user.id),
            ),
          )
          .where(
            and(
              isNull(workspaces.deletedAt),
              cursor
                ? or(
                    gt(workspaces.createdAt, cursor.createdAt),
                    and(eq(workspaces.createdAt, cursor.createdAt), gt(workspaces.id, cursor.id)),
                  )
                : undefined,
            ),
          )
          .orderBy(asc(workspaces.createdAt), asc(workspaces.id))
          .limit(limit + 1);
      });
      return workspaceKeysetPage(rows, limit, (row) => ({
        createdAt: row.createdAt.toISOString(),
        id: row.id,
      }));
    }),

  members: protectedProcedure
    .input(workspaceIdInput.extend(keysetPageInput))
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (created_at, user_id) asc: the member
      // primary key makes the tuple unique inside one workspace.
      const limit = input.limit ?? 50;
      const cursor = decodeWorkspaceCursor(input.cursor);
      const db = requireDb();
      const rows = await db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await requireRole(tx, input.workspaceId, ctx.session.user.id, 'member');
        return tx
          .select({
            userId: workspaceMembers.userId,
            role: workspaceMembers.role,
            name: user.name,
            email: user.email,
            joinedAt: workspaceMembers.createdAt,
          })
          .from(workspaceMembers)
          .innerJoin(user, eq(user.id, workspaceMembers.userId))
          .where(
            and(
              eq(workspaceMembers.workspaceId, input.workspaceId),
              cursor
                ? or(
                    gt(workspaceMembers.createdAt, cursor.createdAt),
                    and(
                      eq(workspaceMembers.createdAt, cursor.createdAt),
                      gt(workspaceMembers.userId, cursor.id),
                    ),
                  )
                : undefined,
            ),
          )
          .orderBy(asc(workspaceMembers.createdAt), asc(workspaceMembers.userId))
          .limit(limit + 1);
      });
      return workspaceKeysetPage(rows, limit, (row) => ({
        createdAt: row.joinedAt.toISOString(),
        id: row.userId,
      }));
    }),

  createInvite: protectedProcedure
    .input(
      workspaceIdInput.extend({
        email: z.string().max(320).nullish(),
        role: z.enum(['admin', 'member']).default('member'),
        expiresInDays: z.number().int().min(1).max(30).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const validated = validateWorkspaceInviteInput(input);
      const token = generateWorkspaceInviteToken();
      const invite = await db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        const inviterRole = await requireRole(tx, input.workspaceId, ctx.session.user.id, 'admin');
        const [liveWorkspace] = await tx
          .select({ id: workspaces.id })
          .from(workspaces)
          .where(and(eq(workspaces.id, input.workspaceId), isNull(workspaces.deletedAt)))
          .limit(1);
        if (!liveWorkspace) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
        }
        if (!canInviteAtRole(inviterRole, input.role)) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Only the workspace owner can invite at admin role',
          });
        }
        const [row] = await tx
          .insert(workspaceInvites)
          .values({
            workspaceId: input.workspaceId,
            email: validated.email,
            role: validated.role,
            tokenHash: hashWorkspaceInviteToken(token),
            createdBy: ctx.session.user.id,
            expiresAt: validated.expiresAt,
          })
          .returning({
            id: workspaceInvites.id,
            workspaceId: workspaceInvites.workspaceId,
            email: workspaceInvites.email,
            role: workspaceInvites.role,
            expiresAt: workspaceInvites.expiresAt,
            createdAt: workspaceInvites.createdAt,
          });
        if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'workspace.invite.created',
          entityType: 'workspace_invite',
          entityId: row.id,
          metadata: { workspaceId: input.workspaceId, role: validated.role },
          topic: 'workspace.member.changed',
          payload: { workspaceId: input.workspaceId, change: 'invite-created' },
        });
        return row;
      });
      // Plaintext token returned exactly once; only its hash is stored.
      return { ...invite, token };
    }),

  listInvites: protectedProcedure
    .input(workspaceIdInput.extend(keysetPageInput))
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (created_at, id) asc (database.md §22).
      const limit = input.limit ?? 50;
      const cursor = decodeWorkspaceCursor(input.cursor);
      const db = requireDb();
      const rows = await db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await requireRole(tx, input.workspaceId, ctx.session.user.id, 'admin');
        return tx
          .select({
            id: workspaceInvites.id,
            email: workspaceInvites.email,
            role: workspaceInvites.role,
            createdBy: workspaceInvites.createdBy,
            expiresAt: workspaceInvites.expiresAt,
            acceptedAt: workspaceInvites.acceptedAt,
            acceptedBy: workspaceInvites.acceptedBy,
            revokedAt: workspaceInvites.revokedAt,
            createdAt: workspaceInvites.createdAt,
          })
          .from(workspaceInvites)
          .where(
            and(
              eq(workspaceInvites.workspaceId, input.workspaceId),
              cursor
                ? or(
                    gt(workspaceInvites.createdAt, cursor.createdAt),
                    and(
                      eq(workspaceInvites.createdAt, cursor.createdAt),
                      gt(workspaceInvites.id, cursor.id),
                    ),
                  )
                : undefined,
            ),
          )
          .orderBy(asc(workspaceInvites.createdAt), asc(workspaceInvites.id))
          .limit(limit + 1);
      });
      return workspaceKeysetPage(rows, limit, (row) => ({
        createdAt: row.createdAt.toISOString(),
        id: row.id,
      }));
    }),

  revokeInvite: protectedProcedure
    .input(workspaceIdInput.extend({ inviteId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await requireRole(tx, input.workspaceId, ctx.session.user.id, 'admin');
        const [invite] = await tx
          .update(workspaceInvites)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(workspaceInvites.id, input.inviteId),
              eq(workspaceInvites.workspaceId, input.workspaceId),
              isNull(workspaceInvites.acceptedAt),
              isNull(workspaceInvites.revokedAt),
            ),
          )
          .returning({ id: workspaceInvites.id, revokedAt: workspaceInvites.revokedAt });
        if (!invite) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Pending invite not found' });
        }
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'workspace.invite.revoked',
          entityType: 'workspace_invite',
          entityId: invite.id,
          metadata: { workspaceId: input.workspaceId },
          topic: 'workspace.member.changed',
          payload: { workspaceId: input.workspaceId, change: 'invite-revoked' },
        });
        return invite;
      });
    }),

  acceptInvite: protectedProcedure
    .input(z.object({ token: z.string().min(20).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const tokenHash = hashWorkspaceInviteToken(input.token);
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await setRlsInviteTokenHash(tx, tokenHash);
        const [invite] = await tx
          .select()
          .from(workspaceInvites)
          .where(eq(workspaceInvites.tokenHash, tokenHash))
          .limit(1);
        if (!invite) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Invite not found' });
        }
        const rejection = workspaceInviteRejection(invite, ctx.session.user.email);
        if (rejection) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: `Invite is ${rejection.replace('-', ' ')}`,
          });
        }
        const [claimed] = await tx
          .update(workspaceInvites)
          .set({ acceptedAt: new Date(), acceptedBy: ctx.session.user.id })
          .where(
            and(
              eq(workspaceInvites.id, invite.id),
              isNull(workspaceInvites.acceptedAt),
              isNull(workspaceInvites.revokedAt),
              // Expiry re-checked in the atomic claim itself, not only
              // in the read above: an invite expiring between the two
              // must not be claimable.
              gt(workspaceInvites.expiresAt, new Date()),
            ),
          )
          .returning({ id: workspaceInvites.id });
        if (!claimed) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Invite was already used' });
        }
        const existing = await membershipRole(tx, invite.workspaceId, ctx.session.user.id);
        if (!existing) {
          await tx.insert(workspaceMembers).values({
            workspaceId: invite.workspaceId,
            userId: ctx.session.user.id,
            role: invite.role,
          });
        }
        const [workspace] = await tx
          .select({
            id: workspaces.id,
            name: workspaces.name,
            slug: workspaces.slug,
          })
          .from(workspaces)
          .where(and(eq(workspaces.id, invite.workspaceId), isNull(workspaces.deletedAt)))
          .limit(1);
        if (!workspace) {
          // Deleted/gone workspace: throwing rolls the claim and the
          // membership back, so the invite is not burned and nobody
          // joins a dead workspace. The post-join select is what makes
          // this decidable under RLS (a non-member cannot see the row
          // before joining, deleted or not).
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
        }
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'workspace.invite.accepted',
          entityType: 'workspace_invite',
          entityId: invite.id,
          metadata: { workspaceId: invite.workspaceId, role: invite.role },
          topic: 'workspace.member.changed',
          payload: { workspaceId: invite.workspaceId, change: 'invite-accepted' },
        });
        nodePermissionCache.invalidateWorkspace(invite.workspaceId);
        return {
          workspaceId: invite.workspaceId,
          name: workspace.name,
          slug: workspace.slug,
          role: existing ?? invite.role,
          alreadyMember: Boolean(existing),
        };
      });
    }),

  /**
   * Public invite preview (PLAN row 61): the token is the credential.
   * Shows what an invite link admits before sign-in/sign-up/accept,
   * with the exact rejection reason when it is not usable.
   */
  invitePreview: t.procedure
    .input(z.object({ token: z.string().min(20).max(200), email: z.string().max(320).nullish() }))
    .query(async ({ input }) => {
      const db = requireDb();
      const tokenHash = hashWorkspaceInviteToken(input.token);
      const loaded = await db.transaction((tx) => loadInviteByToken(tx, tokenHash));
      if (!loaded) {
        return {
          usable: false,
          rejection: 'not-found' as const,
          role: null,
          email: null,
          expiresAt: null,
          workspaceName: null,
          workspaceSlug: null,
          inviterName: null,
        };
      }
      const { invite, workspace, inviterName } = loaded;
      const rejection = workspaceInviteRejection(invite, input.email ?? invite.email ?? '');
      return {
        usable: rejection === null,
        rejection,
        role: invite.role,
        email: invite.email,
        expiresAt: invite.expiresAt,
        workspaceName: workspace?.name ?? null,
        workspaceSlug: workspace?.slug ?? null,
        inviterName,
      };
    }),

  /**
   * Public sign-up admission claim (PLAN row 61): validate the invite
   * for the email about to register and record a short-lived
   * single-use grant the auth hooks consult. The invite itself is
   * claimed only once the account exists.
   */
  claimInviteForSignup: t.procedure
    .input(z.object({ token: z.string().min(20).max(200), email: z.string().min(3).max(320) }))
    .mutation(async ({ input }) => {
      const email = input.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'A valid email is required' });
      }
      const db = requireDb();
      const tokenHash = hashWorkspaceInviteToken(input.token);
      const loaded = await db.transaction((tx) => loadInviteByToken(tx, tokenHash));
      if (!loaded) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Invite not found' });
      }
      const rejection = workspaceInviteRejection(loaded.invite, email);
      if (rejection) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: `Invite is ${rejection.replace('-', ' ')}`,
        });
      }
      // Peek and record with no await between them: single-process
      // grants make first-claim-wins atomic here.
      const decision = inviteSignupGrantClaimDecision(peekInviteSignupGrant(email), tokenHash);
      if (decision === 'conflict') {
        throw new TRPCError({
          code: 'CONFLICT',
          message:
            'A different invite is already claimed for this email; finish that sign-up or retry after it expires',
        });
      }
      recordInviteSignupGrant({ email, tokenHash });
      return {
        ok: true,
        role: loaded.invite.role,
        workspaceName: loaded.workspace?.name ?? null,
        grantExpiresInMinutes: INVITE_SIGNUP_GRANT_TTL_MS / 60000,
      };
    }),

  /** Per-user workspace data root + scoped grants (TODO row 43). */
  myData: protectedProcedure.query(async ({ ctx }) => {
    const dirs = await ensureUserWorkspace(ctx.session.user.id);
    return { ...dirs, grants: await listCapabilityGrants(ctx.session.user.id) };
  }),

  /** Capability check for one host/path/access (TODO row 43). */
  checkPathAccess: protectedProcedure
    .input(
      z.object({
        host: z.string().min(1).max(200).default('local'),
        path: z.string().min(1).max(4000),
        access: z.enum(['read', 'write']).default('read'),
      }),
    )
    .query(async ({ ctx, input }) => ({
      allowed: await hasHostCapability({ userId: ctx.session.user.id, ...input }),
      host: input.host,
      path: input.path,
      access: input.access,
    })),

  /** Explicit workspace ownership transfer (TODO row 45), atomic. */
  transferOwnership: protectedProcedure
    .input(workspaceIdInput.extend({ userId: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      // Every read/write runs in one transaction with the RLS
      // principal set: under the non-owner app role an unset principal
      // sees zero workspace rows, so pre-reads outside the transaction
      // would report every workspace as missing.
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        const [workspace] = await tx
          .select({ id: workspaces.id, slug: workspaces.slug, ownerId: workspaces.ownerId })
          .from(workspaces)
          .where(and(eq(workspaces.id, input.workspaceId), isNull(workspaces.deletedAt)))
          .limit(1);
        if (!workspace) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
        }
        const actorRole = await membershipRole(tx, input.workspaceId, ctx.session.user.id);
        const targetRole = await membershipRole(tx, input.workspaceId, input.userId);
        // Best-effort clash check: a target-owned workspace the actor
        // is not a member of is invisible under RLS, so the unique
        // (owner_id, slug) index is the authoritative guard below.
        const slugClash = await tx
          .select({ id: workspaces.id })
          .from(workspaces)
          .where(
            and(
              eq(workspaces.ownerId, input.userId),
              eq(workspaces.slug, workspace.slug),
              ne(workspaces.id, input.workspaceId),
              isNull(workspaces.deletedAt),
            ),
          )
          .limit(1);
        let plan: WorkspaceTransferPlan;
        try {
          plan = planWorkspaceOwnershipTransfer({
            workspaceId: input.workspaceId,
            actorId: ctx.session.user.id,
            actorRole,
            targetId: input.userId,
            targetRole,
            slugTakenByTarget: slugClash.length > 0,
          });
        } catch (error) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: error instanceof Error ? error.message : 'Ownership transfer refused',
          });
        }
        await tx
          .update(workspaceMembers)
          .set({ role: 'owner' })
          .where(
            and(
              eq(workspaceMembers.workspaceId, plan.workspaceId),
              eq(workspaceMembers.userId, plan.toUserId),
            ),
          );
        await tx
          .update(workspaceMembers)
          .set({ role: plan.previousOwnerRole })
          .where(
            and(
              eq(workspaceMembers.workspaceId, plan.workspaceId),
              eq(workspaceMembers.userId, plan.fromUserId),
            ),
          );
        try {
          const [updated] = await tx
            .update(workspaces)
            .set({ ownerId: plan.toUserId, updatedAt: new Date() })
            .where(eq(workspaces.id, plan.workspaceId))
            .returning({ id: workspaces.id, ownerId: workspaces.ownerId, slug: workspaces.slug });
          if (!updated) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
          nodePermissionCache.invalidateWorkspace(plan.workspaceId);
          return { ...updated, previousOwnerId: plan.fromUserId };
        } catch (error) {
          if (isUniqueViolation(error)) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'The target account already owns a workspace with this slug',
            });
          }
          throw error;
        }
      });
    }),

  /**
   * Effective role for one node, inherited through its folder
   * ancestors (database.md §2): recursive ancestor walk, fail-closed
   * on cross-workspace ancestry, cycles and workspace mismatch.
   */
  nodeAccess: protectedProcedure
    .input(workspaceIdInput.extend({ nodeId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        return resolveNodeAccess(tx, {
          workspaceId: input.workspaceId,
          nodeId: input.nodeId,
          userId: ctx.session.user.id,
        });
      });
    }),

  /**
   * Owner-only per-workspace export (database.md §2): every tenant
   * row incl. search chunks, secret columns redacted, blob manifest
   * for the object store, explicit per-table truncation flags.
   */
  exportData: protectedProcedure
    .input(
      workspaceIdInput.extend({
        rowCapPerTable: z.number().int().min(1).max(20000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await requireRole(tx, input.workspaceId, ctx.session.user.id, 'owner');
        const exported = await exportWorkspaceData(
          tx,
          input.workspaceId,
          input.rowCapPerTable ?? 5000,
        );
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          action: 'workspace.exported',
          entityType: 'workspace',
          entityId: input.workspaceId,
          metadata: {
            tables: Object.keys(exported.tables).length,
            truncated: Object.values(exported.tables).some((table) => table.truncated),
          },
          topic: 'workspace.member.changed',
          payload: { workspaceId: input.workspaceId, change: 'exported' },
        });
        return exported;
      });
    }),

  /**
   * Async owner-only export (database.md §2): queues the export
   * job for large workspaces; the worker writes the artefact blob
   * and audits its sha. Repeat requests coalesce into the active
   * job (`deduped: true`, same job id).
   */
  exportDataAsync: protectedProcedure
    .input(
      workspaceIdInput.extend({
        rowCapPerTable: z.number().int().min(1).max(20000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await requireRole(tx, input.workspaceId, ctx.session.user.id, 'owner');
        const queued = await enqueueWorkspaceExport(tx, {
          workspaceId: input.workspaceId,
          userId: ctx.session.user.id,
          rowCapPerTable: input.rowCapPerTable,
        });
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          action: 'workspace.export.queued',
          entityType: 'workspace',
          entityId: input.workspaceId,
          metadata: { jobId: queued.id, deduped: queued.deduped },
          topic: 'workspace.member.changed',
          payload: { workspaceId: input.workspaceId, change: 'export-queued', jobId: queued.id },
        });
        return { jobId: queued.id, deduped: queued.deduped };
      });
    }),

  /**
   * Owner-only export artefacts (database.md §2/§9): background
   * exports recorded in the audit trail for this workspace, newest
   * first. Synchronous exports carry no artefact and never list.
   */
  exportArtefacts: protectedProcedure.input(workspaceIdInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    return db.transaction(async (tx) => {
      await setRlsUserId(tx, ctx.session.user.id);
      await requireRole(tx, input.workspaceId, ctx.session.user.id, 'owner');
      return loadExportArtefacts(tx, input.workspaceId);
    });
  }),

  /**
   * Owner-only artefact download: the sha must be tied to this
   * workspace by its `workspace.exported` audit row and the caller
   * must still be owner — knowing a sha alone never grants bytes.
   * Under the cap (`DOCKFLOW_EXPORT_ARTEFACT_MAX_BYTES`) bytes ride
   * in-band base64; past it, object storage (S3/R2/MinIO) returns a
   * short-lived presigned direct-transfer URL instead, and the
   * local store refuses with the cap named. Either way the
   * download is audited like the export itself.
   */
  exportArtefactDownload: protectedProcedure
    .input(
      workspaceIdInput.extend({
        sha256: z.string().refine(isSha256, 'sha256 must be lowercase sha256 hex'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const artefact = await db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await requireRole(tx, input.workspaceId, ctx.session.user.id, 'owner');
        const artefacts = await loadExportArtefacts(tx, input.workspaceId);
        return artefacts.find((entry) => entry.sha256 === input.sha256);
      });
      if (!artefact) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Export artefact not found' });
      }
      const store = resolveBlobStore();
      const cap = exportArtefactMaxBytes();
      if (artefact.sizeBytes > cap && store.presignGet) {
        const presigned = await store.presignGet(artefact.sha256);
        await db.transaction(async (tx) => {
          await setRlsUserId(tx, ctx.session.user.id);
          await writeAuditAndOutbox(tx, {
            userId: ctx.session.user.id,
            actorType: 'user',
            actorId: ctx.session.user.id,
            workspaceId: input.workspaceId,
            action: 'workspace.export.downloaded',
            entityType: 'workspace',
            entityId: input.workspaceId,
            metadata: {
              blobSha: artefact.sha256,
              sizeBytes: artefact.sizeBytes,
              presigned: true,
              presignedExpiresAt: presigned.expiresAt,
            },
            topic: 'workspace.member.changed',
            payload: {
              workspaceId: input.workspaceId,
              change: 'export-downloaded',
              blobSha: artefact.sha256,
            },
          });
        });
        return {
          sha256: artefact.sha256,
          sizeBytes: artefact.sizeBytes,
          dataBase64: null,
          presignedUrl: presigned.url,
          presignedExpiresAt: presigned.expiresAt,
        };
      }
      if (artefact.sizeBytes > cap) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Export artefact exceeds the download cap',
        });
      }
      const bytes = await store.get(artefact.sha256);
      if (bytes.byteLength > cap) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Export artefact exceeds the download cap',
        });
      }
      await db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          action: 'workspace.export.downloaded',
          entityType: 'workspace',
          entityId: input.workspaceId,
          metadata: { blobSha: artefact.sha256, sizeBytes: bytes.byteLength },
          topic: 'workspace.member.changed',
          payload: {
            workspaceId: input.workspaceId,
            change: 'export-downloaded',
            blobSha: artefact.sha256,
          },
        });
      });
      return {
        sha256: artefact.sha256,
        sizeBytes: bytes.byteLength,
        dataBase64: Buffer.from(bytes).toString('base64'),
        presignedUrl: null,
        presignedExpiresAt: null,
      };
    }),

  /**
   * Owner-only workspace erasure (database.md §2): hard delete of
   * the workspace and every tenant row it owns, confirmed by
   * re-typing the slug. Personal workspaces refuse — that is account
   * erasure, a separate pipeline. Audit trail survives set-null.
   */
  erase: protectedProcedure
    .input(workspaceIdInput.extend({ confirmSlug: z.string().min(1).max(80) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        const [workspace] = await tx
          .select({ slug: workspaces.slug, kind: workspaces.kind })
          .from(workspaces)
          .where(and(eq(workspaces.id, input.workspaceId), isNull(workspaces.deletedAt)))
          .limit(1);
        if (!workspace) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
        }
        const role = await membershipRole(tx, input.workspaceId, ctx.session.user.id);
        const refusal = workspaceErasureRefusal({
          role,
          kind: workspace.kind,
          slug: workspace.slug,
          confirmSlug: input.confirmSlug,
        });
        if (refusal) {
          throw new TRPCError({
            code: refusal === 'slug-mismatch' ? 'BAD_REQUEST' : 'FORBIDDEN',
            message: `Workspace erasure refused: ${refusal}`,
          });
        }
        const erased = await eraseWorkspaceData(tx, input.workspaceId);
        // Audit/outbox after the delete, keyed by entity id with no
        // workspace FK: the trail and the relay event survive the
        // erasure they describe instead of being erased with it.
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'workspace.erased',
          entityType: 'workspace',
          entityId: input.workspaceId,
          metadata: { slug: workspace.slug, rowCounts: erased.rowCounts },
          topic: 'workspace.member.changed',
          payload: { workspaceId: input.workspaceId, change: 'erased' },
        });
        nodePermissionCache.invalidateWorkspace(input.workspaceId);
        return erased;
      });
    }),

  /**
   * Async owner-only erasure (database.md §2): same slug re-type
   * confirmation and refusals as `erase`, then queues the erasure
   * job for large workspaces. The handler re-checks ownership at
   * execution; repeat requests coalesce into the active job.
   */
  eraseAsync: protectedProcedure
    .input(workspaceIdInput.extend({ confirmSlug: z.string().min(1).max(80) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        const [workspace] = await tx
          .select({ slug: workspaces.slug, kind: workspaces.kind })
          .from(workspaces)
          .where(and(eq(workspaces.id, input.workspaceId), isNull(workspaces.deletedAt)))
          .limit(1);
        if (!workspace) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
        }
        const role = await membershipRole(tx, input.workspaceId, ctx.session.user.id);
        const refusal = workspaceErasureRefusal({
          role,
          kind: workspace.kind,
          slug: workspace.slug,
          confirmSlug: input.confirmSlug,
        });
        if (refusal) {
          throw new TRPCError({
            code: refusal === 'slug-mismatch' ? 'BAD_REQUEST' : 'FORBIDDEN',
            message: `Workspace erasure refused: ${refusal}`,
          });
        }
        const queued = await enqueueWorkspaceErasure(tx, {
          workspaceId: input.workspaceId,
          userId: ctx.session.user.id,
        });
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          workspaceId: input.workspaceId,
          action: 'workspace.erasure.queued',
          entityType: 'workspace',
          entityId: input.workspaceId,
          metadata: { jobId: queued.id, deduped: queued.deduped, slug: workspace.slug },
          topic: 'workspace.member.changed',
          payload: { workspaceId: input.workspaceId, change: 'erasure-queued', jobId: queued.id },
        });
        return { jobId: queued.id, deduped: queued.deduped };
      });
    }),
});
