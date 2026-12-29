import { user } from '@dockflow/client/db/auth-schema';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import {
  canAdministerAccounts,
  effectiveAccountRole,
  hostAccessChangeAllowed,
  roleAssignmentEffects,
  roleChangeAllowed,
} from './account-role';
import { accountRoleFor, accountsOldestFirst, configuredOwnerEmail } from './assistant';
import { writeAuditAndOutbox } from './audit-outbox';
import { hasHostAccess } from './host-access';
import { grantHostCapability, listCapabilityGrants, revokeHostCapability } from './host-capability';
import { type AccountTransferPlan, planAccountOwnershipTransfer } from './ownership-transfer';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Account administration (anyone programme, TODO 102): stored roles
 * owner/admin/member. Owners change roles (promoting another account
 * to owner transfers ownership, previous owner becomes admin);
 * owners and admins manage host access. Bootstrap fallback in
 * account-role.ts keeps existing installs owned until a role is stored.
 */
async function requireAdmin(candidate: { id: string; email: string }) {
  const role = await accountRoleFor(candidate);
  if (!canAdministerAccounts(role)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Account administration is managed by owner and admin accounts',
    });
  }
  return role;
}

export const adminRouter = t.router({
  status: protectedProcedure.query(async ({ ctx }) => {
    const role = await accountRoleFor(ctx.session.user);
    return {
      isOwner: role === 'owner',
      role,
      userId: ctx.session.user.id,
      hostAccess: await hasHostAccess(ctx.session.user.id),
    };
  }),

  users: protectedProcedure.query(async ({ ctx }) => {
    await requireAdmin(ctx.session.user);
    const db = requireDb();
    const rows = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        hostAccess: user.hostAccess,
        role: user.role,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(asc(user.createdAt), asc(user.email));
    return rows.map((row) => ({
      ...row,
      role: effectiveAccountRole(row, rows, configuredOwnerEmail()),
    }));
  }),

  setHostAccess: protectedProcedure
    .input(z.object({ userId: z.string().min(1).max(200), hostAccess: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const actorRole = await requireAdmin(ctx.session.user);
      const accounts = await accountsOldestFirst();
      const target = accounts.find((account) => account.id === input.userId);
      if (!target) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Account not found' });
      }
      if (
        !hostAccessChangeAllowed({
          actorRole,
          actorId: ctx.session.user.id,
          targetId: input.userId,
          targetRole: effectiveAccountRole(target, accounts, configuredOwnerEmail()),
        })
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message:
            "Admins manage host access for other accounts; the owner manages their own and admins'",
        });
      }
      const db = requireDb();
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(user)
          .set({ hostAccess: input.hostAccess, updatedAt: new Date() })
          .where(eq(user.id, input.userId))
          .returning({ id: user.id, hostAccess: user.hostAccess });
        if (!row) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Account not found' });
        }
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'account.host-access.changed',
          entityType: 'user',
          entityId: input.userId,
          metadata: { hostAccess: input.hostAccess },
          topic: 'account.host-access.changed',
          payload: { userId: input.userId, hostAccess: input.hostAccess },
        });
        return row;
      });
    }),

  setRole: protectedProcedure
    .input(
      z.object({
        userId: z.string().min(1).max(200),
        role: z.enum(['owner', 'admin', 'member']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const actorRole = await accountRoleFor(ctx.session.user);
      if (
        !roleChangeAllowed({
          actorRole,
          actorId: ctx.session.user.id,
          targetId: input.userId,
          nextRole: input.role,
        })
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the owner changes roles; transfer ownership by promoting another account',
        });
      }
      const accounts = await accountsOldestFirst();
      const actor = accounts.find((account) => account.id === ctx.session.user.id);
      const effects = roleAssignmentEffects({
        actorId: ctx.session.user.id,
        actorStoredRole: actor?.role,
        targetId: input.userId,
        nextRole: input.role,
      });
      const db = requireDb();
      // Atomic: a role change (ownership transfer included) lands whole
      // or not at all — exactly one stored owner exists afterwards.
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(user)
          .set({ role: effects.targetRole, updatedAt: new Date() })
          .where(eq(user.id, input.userId))
          .returning({ id: user.id, role: user.role });
        if (!row) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Account not found' });
        }
        if (effects.demoteOtherOwners) {
          // Single stored owner: everyone else who held it becomes admin.
          await tx
            .update(user)
            .set({ role: 'admin', updatedAt: new Date() })
            .where(and(ne(user.id, input.userId), eq(user.role, 'owner')));
        }
        if (effects.persistActorAs) {
          // Bootstrap owner had no stored role: persist them so the
          // fallback stops and exactly one stored owner exists.
          await tx
            .update(user)
            .set({ role: effects.persistActorAs, updatedAt: new Date() })
            .where(eq(user.id, ctx.session.user.id));
        }
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'account.role.changed',
          entityType: 'user',
          entityId: input.userId,
          metadata: { role: input.role },
          topic: 'account.role.changed',
          payload: { userId: input.userId, role: input.role },
        });
        return row;
      });
    }),

  /** Explicit ownership transfer (TODO row 45): owner -> another account, atomic. */
  transferOwnership: protectedProcedure
    .input(z.object({ userId: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const actorRole = await accountRoleFor(ctx.session.user);
      const [target] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, input.userId))
        .limit(1);
      let plan: AccountTransferPlan;
      try {
        plan = planAccountOwnershipTransfer({
          actorId: ctx.session.user.id,
          actorRole,
          targetId: input.userId,
          targetExists: Boolean(target),
        });
      } catch (error) {
        throw new TRPCError({
          code: target ? 'FORBIDDEN' : 'NOT_FOUND',
          message: error instanceof Error ? error.message : 'Ownership transfer refused',
        });
      }
      return db.transaction(async (tx) => {
        await tx
          .update(user)
          .set({ role: 'owner', updatedAt: new Date() })
          .where(eq(user.id, plan.toUserId));
        await tx
          .update(user)
          .set({ role: plan.previousOwnerRole, updatedAt: new Date() })
          .where(and(ne(user.id, plan.toUserId), eq(user.role, 'owner')));
        await tx
          .update(user)
          .set({ role: plan.previousOwnerRole, updatedAt: new Date() })
          .where(eq(user.id, plan.fromUserId));
        await writeAuditAndOutbox(tx, {
          userId: ctx.session.user.id,
          actorType: 'user',
          actorId: ctx.session.user.id,
          action: 'account.ownership.transferred',
          entityType: 'user',
          entityId: plan.toUserId,
          metadata: { previousOwnerId: plan.fromUserId },
          topic: 'account.role.changed',
          payload: { userId: plan.toUserId, role: 'owner' },
        });
        return { ownerId: plan.toUserId, previousOwnerId: plan.fromUserId };
      });
    }),

  /** Scoped host capability grants (TODO row 43), owner/admin managed. */
  capabilityGrants: protectedProcedure
    .input(z.object({ userId: z.string().min(1).max(200) }))
    .query(async ({ ctx, input }) => {
      await requireAdmin(ctx.session.user);
      return listCapabilityGrants(input.userId);
    }),

  grantCapability: protectedProcedure
    .input(
      z.object({
        userId: z.string().min(1).max(200),
        host: z.string().min(1).max(200),
        pathPrefix: z.string().min(1).max(2000),
        access: z.enum(['read', 'write']).default('read'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireAdmin(ctx.session.user);
      try {
        return await grantHostCapability({
          userId: input.userId,
          grantedBy: ctx.session.user.id,
          grant: { host: input.host, pathPrefix: input.pathPrefix, access: input.access },
        });
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Invalid capability grant',
        });
      }
    }),

  revokeCapability: protectedProcedure
    .input(
      z.object({
        userId: z.string().min(1).max(200),
        host: z.string().min(1).max(200),
        pathPrefix: z.string().min(1).max(2000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireAdmin(ctx.session.user);
      const revoked = await revokeHostCapability({ ...input, revokedBy: ctx.session.user.id });
      if (!revoked) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Capability grant not found' });
      }
      return { revoked: true };
    }),
});
