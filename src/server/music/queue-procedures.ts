import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicQueue } from '../../db/schema';
import { protectedProcedure, requireDb } from '../procedure';

/** Persisted playback queue procedures. */
export const musicQueueProcedures = {
  queue: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const [row] = await db
      .select()
      .from(musicQueue)
      .where(eq(musicQueue.userId, ctx.session.user.id))
      .limit(1);
    return (
      row ?? {
        userId: ctx.session.user.id,
        items: [],
        currentIndex: -1,
        contextLabel: '',
        shuffle: false,
        repeat: 'off',
        updatedAt: new Date(),
      }
    );
  }),
  setQueue: protectedProcedure
    .input(
      z.object({
        items: z
          .array(
            z.object({
              trackId: z.number().int().nullable(),
              title: z.string().min(1).max(500),
              artist: z.string().max(500),
              artworkUrl: z.string().max(2000).nullable(),
              url: z.string().max(4000).nullable(),
              durationMs: z.number().int().nullable(),
              origin: z.enum(['context', 'queued', 'autoplay']).optional(),
            }),
          )
          .max(1000),
        currentIndex: z.number().int().min(-1).max(999),
        contextLabel: z.string().max(200).default(''),
        shuffle: z.boolean().default(false),
        repeat: z.enum(['off', 'all', 'one']).default('off'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const values = {
        userId: ctx.session.user.id,
        items: input.items,
        currentIndex: Math.min(input.currentIndex, input.items.length - 1),
        contextLabel: input.contextLabel,
        shuffle: input.shuffle,
        repeat: input.repeat,
        updatedAt: new Date(),
      };
      const [row] = await db
        .insert(musicQueue)
        .values(values)
        .onConflictDoUpdate({ target: musicQueue.userId, set: values })
        .returning();
      return row;
    }),
};
              // Slice 43: context vs explicitly queued (context-aware next).
              origin: z.enum(['context', 'queued']).optional(),
