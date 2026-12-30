import { rm } from 'node:fs/promises';
import { user } from '@dockflow/client/db/auth-schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  type AccountErasureWorkspace,
  eraseAccountData,
  planAccountErasure,
} from './account-erasure';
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
import { nodePermissionCache } from './node-permissions';
import { type AccountTransferPlan, planAccountOwnershipTransfer } from './ownership-transfer';
import { protectedProcedure, requireDb, t } from './procedure';
import { userWorkspaceRoot } from './user-workspace-data';
import { setRlsUserId } from './workspace-rls';

/**
 * Account administration (anyone programme, TODO 102): stored roles
 * owner/admin/member. Owners change roles (promoting another account
 * to owner transfers ownership, previous owner becomes admin);
 * owners and admins manage host access. Bootstrap fallback in
 * account-role.ts keeps existing installs owned until a role is stored.
 */
type AdminDb = ReturnType<typeof requireDb>;
type AdminTx = Parameters<Parameters<AdminDb['transaction']>[0]>[0];

/**
 * Everything account erasure planning needs, read inside the erasure
 * transaction under the account's RLS principal: effective role,
 * other-account count, and every workspace the account owns or
 * belongs to with the member list of the owned ones (transfer
 * candidates). Neighbours' member lists are never read.
 */
async function loadAccountErasureContext(tx: AdminTx, userId: string) {
  const accounts = await tx.execute(sql`
    select id, email, role from "user" order by created_at asc, email asc
  `);
  const self = accounts.rows.find((row) => row.id === userId);
  if (!self) throw new TRPCError({ code: 'NOT_FOUND', message: 'Account not found' });
  const email = String(self.email);
  const effectiveRole = effectiveAccountRole(
    { id: userId, email, role: self.role },
    accounts.rows.map((row) => ({
      id: String(row.id),
      email: String(row.email),
      role: row.role,
    })),
    configuredOwnerEmail(),
  );
  const workspaceRows = await tx.execute(sql`
    select distinct w.id, w.slug, w.kind, w.owner_id
    from workspaces w
    left join workspace_members m on m.workspace_id = w.id
    where (w.owner_id = ${userId} or m.user_id = ${userId}) and w.deleted_at is null
    order by w.slug asc
  `);
  const memberRows = await tx.execute(sql`
    select m.workspace_id, m.user_id, m.role, u.email
    from workspace_members m
    join workspaces w on w.id = m.workspace_id
    join "user" u on u.id = m.user_id
    where w.owner_id = ${userId}
    order by u.email asc
  `);
  const membersByWorkspace = new Map<string, { userId: string; email: string; role: string }[]>();
  for (const row of memberRows.rows) {
    const list = membersByWorkspace.get(String(row.workspace_id)) ?? [];
    list.push({ userId: String(row.user_id), email: String(row.email), role: String(row.role) });
    membersByWorkspace.set(String(row.workspace_id), list);
  }
  const workspaces: AccountErasureWorkspace[] = workspaceRows.rows.map((row) => ({
    id: String(row.id),
    slug: String(row.slug),
    kind: String(row.kind),
    ownerId: String(row.owner_id),
    memberIds: (membersByWorkspace.get(String(row.id)) ?? []).map((member) => member.userId),
  }));
  return {
    email,
    effectiveRole,
    otherAccountCount: accounts.rows.length - 1,
    workspaces,
    membersByWorkspace,
  };
}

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

  /**
   * Account erasure preview (database.md §2): what erasing this
   * account would do — personal/sole-member workspaces erased,
   * shared workspaces needing a transfer target, memberships left,
   * and the fail-closed blockers (install owner, shared owner).
   */
  accountErasurePreview: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    return db.transaction(async (tx) => {
      await setRlsUserId(tx, ctx.session.user.id);
      const context = await loadAccountErasureContext(tx, ctx.session.user.id);
      const planned = planAccountErasure({
        userId: ctx.session.user.id,
        email: context.email,
        confirmEmail: context.email,
        effectiveRole: context.effectiveRole,
        otherAccountCount: context.otherAccountCount,
        workspaces: context.workspaces,
      });
      return {
        email: context.email,
        effectiveRole: context.effectiveRole,
        otherAccountCount: context.otherAccountCount,
        sharedOwnedWorkspaces: context.workspaces
          .filter(
            (workspace) =>
              workspace.ownerId === ctx.session.user.id &&
              workspace.kind !== 'personal' &&
              workspace.memberIds.some((memberId) => memberId !== ctx.session.user.id),
          )
          .map((workspace) => ({
            id: workspace.id,
            slug: workspace.slug,
            members: (context.membersByWorkspace.get(workspace.id) ?? []).filter(
              (member) => member.userId !== ctx.session.user.id,
            ),
          })),
        refusals: 'refusals' in planned ? planned.refusals : [],
      };
    });
  }),

  /**
   * Erase my account (database.md §2): self-only hard delete of the
   * account, its personal workspace and every account-owned row,
   * confirmed by re-typing the account email. Shared workspaces the
   * account owns transfer to a named existing member in the same
   * transaction or the whole erasure refuses — neighbours are never
   * erased. Sessions, MCP tokens and Keychain secrets cascade with
   * the user row; the audit trail survives set-null. MCP exposes
   * this gated (two-step confirmation, classify-tool).
   */
  eraseMyAccount: protectedProcedure
    .input(
      z.object({
        confirmEmail: z.string().min(3).max(320),
        transfers: z
          .array(z.object({ workspaceId: z.string().uuid(), toUserId: z.string().min(1).max(200) }))
          .max(100)
          .default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      const erased = await db.transaction(async (tx) => {
        await setRlsUserId(tx, userId);
        const context = await loadAccountErasureContext(tx, userId);
        const planned = planAccountErasure({
          userId,
          email: context.email,
          confirmEmail: input.confirmEmail,
          effectiveRole: context.effectiveRole,
          otherAccountCount: context.otherAccountCount,
          workspaces: context.workspaces,
          transfers: input.transfers,
        });
        if ('refusals' in planned) {
          throw new TRPCError({
            code: planned.refusals.some((refusal) => refusal.code === 'email-mismatch')
              ? 'BAD_REQUEST'
              : 'FORBIDDEN',
            message: `Account erasure refused: ${planned.refusals
              .map((refusal) =>
                'slug' in refusal ? `${refusal.code} (${refusal.slug})` : refusal.code,
              )
              .join(', ')}`,
          });
        }
        const result = await eraseAccountData(tx, {
          userId,
          email: context.email,
          plan: planned.plan,
        });
        // Trail after the delete, keyed by entity id with no user FK
        // and no email: the audit row survives the erasure it
        // describes without retaining the erased identity.
        await writeAuditAndOutbox(tx, {
          actorType: 'system',
          action: 'account.erased',
          entityType: 'user',
          entityId: userId,
          metadata: {
            erasedWorkspaces: result.erasedWorkspaceIds.length,
            transferredWorkspaces: result.transferredWorkspaceIds.length,
            leftWorkspaces: result.leftWorkspaceIds.length,
            reparentedNeighbourNodes: result.reparentedNeighbourNodes,
            counts: result.counts,
          },
          topic: 'account.erased',
          payload: { userId },
        });
        for (const workspaceId of [
          ...result.erasedWorkspaceIds,
          ...result.transferredWorkspaceIds,
          ...result.leftWorkspaceIds,
        ]) {
          nodePermissionCache.invalidateWorkspace(workspaceId);
        }
        return result;
      });
      // Per-account filesystem root goes after the DB commit; a
      // failure here is reported in the result, never hidden and
      // never rolls back an erasure that already happened.
      let filesRemoved = true;
      try {
        await rm(userWorkspaceRoot(userId).root, { recursive: true, force: true });
      } catch (error) {
        ignoreCaughtError(
          'erase my account in admin',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
        filesRemoved = false;
      }
      return { ...erased, filesRemoved };
    }),
});
