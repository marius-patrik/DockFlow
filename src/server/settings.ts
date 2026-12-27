import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { userSettings } from '../db/schema';
import { protectedProcedure, requireDb, t } from './procedure';

const MAX_SETTINGS_BYTES = 256 * 1024;

/**
 * Per-user settings values. The client renders the form dynamically from
 * `settings.json` (project root) and stores flat key/value JSON here; the
 * server treats it as an opaque object, like layouts.
 */
export const settingsRouter = t.router({
  get: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const [row] = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, ctx.session.user.id))
      .limit(1);
    if (!row) return { data: null, updatedAt: null };
    return { data: row.data as Record<string, unknown>, updatedAt: row.updatedAt.toISOString() };
  }),
  save: protectedProcedure
    .input(z.object({ data: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ ctx, input }) => {
      if (Buffer.byteLength(JSON.stringify(input.data), 'utf8') > MAX_SETTINGS_BYTES) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Settings data exceeds 256 KB',
        });
      }
      const db = requireDb();
      const updatedAt = new Date();
      await db
        .insert(userSettings)
        .values({ userId: ctx.session.user.id, data: input.data, updatedAt })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: { data: input.data, updatedAt },
        });
      return { updatedAt: updatedAt.toISOString() };
    }),
});
