import { TRPCError } from '@trpc/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { user } from '../db/auth-schema';
import { isMachineOwner } from './assistant';
import { hasHostAccess } from './host-access';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Host-access administration (docs/plans/host-access.md). Only the
 * machine owner (Assistant-bridge rule) lists accounts or flips the
 * flag; every account can read its own status.
 */
async function requireOwner(candidate: { id: string; email: string }): Promise<void> {
  if (!(await isMachineOwner(candidate))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Host access is managed by the machine owner account',
    });
  }
}

export const adminRouter = t.router({
  status: protectedProcedure.query(async ({ ctx }) => ({
    isOwner: await isMachineOwner(ctx.session.user),
    hostAccess: await hasHostAccess(ctx.session.user.id),
  })),

  users: protectedProcedure.query(async ({ ctx }) => {
    await requireOwner(ctx.session.user);
    const db = requireDb();
    return db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        hostAccess: user.hostAccess,
        createdAt: user.createdAt,
      })
      .from(user)
      .orderBy(asc(user.createdAt), asc(user.email));
  }),

  setHostAccess: protectedProcedure
    .input(z.object({ userId: z.string().min(1).max(200), hostAccess: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await requireOwner(ctx.session.user);
      const db = requireDb();
      const [row] = await db
        .update(user)
        .set({ hostAccess: input.hostAccess, updatedAt: new Date() })
        .where(eq(user.id, input.userId))
        .returning({ id: user.id, hostAccess: user.hostAccess });
      if (!row) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Account not found' });
      }
      return row;
    }),
});
