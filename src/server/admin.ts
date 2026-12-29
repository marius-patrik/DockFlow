import { TRPCError } from '@trpc/server';
import { and, asc, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { user } from '../db/auth-schema';
import { canAdministerAccounts, effectiveAccountRole, roleChangeAllowed } from './account-role';
import { accountRoleFor, configuredOwnerEmail } from './assistant';
import { writeAuditAndOutbox } from './audit-outbox';
import { hasHostAccess } from './host-access';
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
      await requireAdmin(ctx.session.user);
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
      const db = requireDb();
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(user)
          .set({ role: input.role, updatedAt: new Date() })
          .where(eq(user.id, input.userId))
          .returning({ id: user.id, role: user.role });
        if (!row) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Account not found' });
        }
        if (input.role === 'owner') {
          // Single stored owner: everyone else who held it becomes admin.
          await tx
            .update(user)
            .set({ role: 'admin', updatedAt: new Date() })
            .where(and(ne(user.id, input.userId), eq(user.role, 'owner')));
          // Bootstrap owner had no stored role: persist them as admin so
          // the fallback cannot resurrect a second owner.
          if (ctx.session.user.id !== input.userId) {
            await tx
              .update(user)
              .set({ role: 'admin', updatedAt: new Date() })
              .where(eq(user.id, ctx.session.user.id));
          }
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
});
