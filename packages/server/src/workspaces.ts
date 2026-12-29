import { user } from '@dockflow/client/db/auth-schema';
import {
  type WorkspaceRole,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from '@dockflow/client/db/workspace-schema';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import { hasHostCapability, listCapabilityGrants } from './host-capability';
import { planWorkspaceOwnershipTransfer, type WorkspaceTransferPlan } from './ownership-transfer';
import { protectedProcedure, requireDb, t } from './procedure';
import { ensureUserWorkspace } from './user-workspace-data';
import {
  canInviteAtRole,
  generateWorkspaceInviteToken,
  hashWorkspaceInviteToken,
  validateWorkspaceInviteInput,
  workspaceInviteRejection,
} from './workspace-invites';
import { setRlsUserId, validateWorkspaceInput, workspaceRoleAtLeast } from './workspace-rls';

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
  db: Db,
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
        const [workspace] = await tx.insert(workspaces).values(validated).returning();
        if (!workspace) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await tx.insert(workspaceMembers).values({
          workspaceId: workspace.id,
          userId: ctx.session.user.id,
          role: 'owner',
        });
        return { ...workspace, role: 'owner' as const };
      });
    }),

  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    return db
      .select({
        id: workspaces.id,
        ownerId: workspaces.ownerId,
        name: workspaces.name,
        slug: workspaces.slug,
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
      .where(isNull(workspaces.deletedAt))
      .orderBy(asc(workspaces.createdAt), asc(workspaces.slug));
  }),

  members: protectedProcedure.input(workspaceIdInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    await requireRole(db, input.workspaceId, ctx.session.user.id, 'member');
    return db
      .select({
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        name: user.name,
        email: user.email,
        joinedAt: workspaceMembers.createdAt,
      })
      .from(workspaceMembers)
      .innerJoin(user, eq(user.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.workspaceId, input.workspaceId))
      .orderBy(asc(workspaceMembers.createdAt), asc(user.email));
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
      const inviterRole = await requireRole(db, input.workspaceId, ctx.session.user.id, 'admin');
      if (!canInviteAtRole(inviterRole, input.role)) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the workspace owner can invite at admin role',
        });
      }
      const validated = validateWorkspaceInviteInput(input);
      const token = generateWorkspaceInviteToken();
      const [invite] = await db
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
      if (!invite) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      // Plaintext token returned exactly once; only its hash is stored.
      return { ...invite, token };
    }),

  listInvites: protectedProcedure.input(workspaceIdInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    await requireRole(db, input.workspaceId, ctx.session.user.id, 'admin');
    return db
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
      .where(eq(workspaceInvites.workspaceId, input.workspaceId))
      .orderBy(asc(workspaceInvites.createdAt));
  }),

  revokeInvite: protectedProcedure
    .input(workspaceIdInput.extend({ inviteId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await requireRole(db, input.workspaceId, ctx.session.user.id, 'admin');
      const [invite] = await db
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
      return invite;
    }),

  acceptInvite: protectedProcedure
    .input(z.object({ token: z.string().min(20).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [invite] = await db
        .select()
        .from(workspaceInvites)
        .where(eq(workspaceInvites.tokenHash, hashWorkspaceInviteToken(input.token)))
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
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
        const [claimed] = await tx
          .update(workspaceInvites)
          .set({ acceptedAt: new Date(), acceptedBy: ctx.session.user.id })
          .where(
            and(
              eq(workspaceInvites.id, invite.id),
              isNull(workspaceInvites.acceptedAt),
              isNull(workspaceInvites.revokedAt),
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
        return {
          workspaceId: invite.workspaceId,
          name: workspace?.name ?? null,
          slug: workspace?.slug ?? null,
          role: existing ?? invite.role,
          alreadyMember: Boolean(existing),
        };
      });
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
      const [workspace] = await db
        .select({ id: workspaces.id, slug: workspaces.slug, ownerId: workspaces.ownerId })
        .from(workspaces)
        .where(and(eq(workspaces.id, input.workspaceId), isNull(workspaces.deletedAt)))
        .limit(1);
      if (!workspace) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
      }
      const [actorRole, targetRole, slugClash] = await Promise.all([
        membershipRole(db, input.workspaceId, ctx.session.user.id),
        membershipRole(db, input.workspaceId, input.userId),
        db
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
          .limit(1),
      ]);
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
      return db.transaction(async (tx) => {
        await setRlsUserId(tx, ctx.session.user.id);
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
        const [updated] = await tx
          .update(workspaces)
          .set({ ownerId: plan.toUserId, updatedAt: new Date() })
          .where(eq(workspaces.id, plan.workspaceId))
          .returning({ id: workspaces.id, ownerId: workspaces.ownerId, slug: workspaces.slug });
        if (!updated) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        return { ...updated, previousOwnerId: plan.fromUserId };
      });
    }),
});
