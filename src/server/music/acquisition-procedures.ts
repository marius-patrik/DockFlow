import { stat } from 'node:fs/promises';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicAcquisitions, musicTracks } from '../../db/schema';
import { trackWaveformPeaks } from '../music-waveform';
import { hostProcedure, protectedProcedure, requireDb } from '../procedure';
import { acquire } from './acquire';

/** Link acquisition, waveform peaks and acquisition history procedures. */
export const musicAcquisitionProcedures = {
  acquireFromLink: hostProcedure
    .input(z.object({ input: z.string().min(4).max(4000), attested: z.literal(true) }))
    .mutation(({ ctx, input }) => acquire(ctx.session.user.id, input.input)),
  waveform: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        buckets: z.number().int().min(24).max(960).default(240),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [track] = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.id, input.trackId), eq(musicTracks.userId, ctx.session.user.id)))
        .limit(1);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      if (track.residency !== 'server' || !track.location)
        return { peaks: [] as number[], residency: track.residency };
      const info = await stat(track.location).catch(() => null);
      if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track file missing' });
      const peaks = await trackWaveformPeaks(
        track.location,
        `${track.location}:${info.size}:${info.mtimeMs}`,
        input.buckets,
      );
      return { peaks, residency: track.residency };
    }),
  acquisitions: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    return db
      .select()
      .from(musicAcquisitions)
      .where(eq(musicAcquisitions.userId, ctx.session.user.id))
      .orderBy(desc(musicAcquisitions.createdAt))
      .limit(50);
  }),
};
