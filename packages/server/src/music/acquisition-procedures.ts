import { stat } from 'node:fs/promises';
import { musicAcquisitions, musicTracks } from '@dockflow/client/db/schema';
import {
  acquisitionGate,
  classifyAcquisitionLink,
  freeProviderLicence,
  resolveImportTarget,
  scoreYoutubeCandidates,
  youtubeEmbedLocation,
} from '@dockflow/client/lib/music-acquisition';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { decodeKeysetCursor } from '../decode-keyset-cursor';
import { musicAcquisitionsKeysetPage } from '../music-acquisitions-keyset-page';
import { trackWaveformPeaks } from '../music-waveform';
import { hostProcedure, protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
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
      const info = await stat(track.location).catch((error: unknown) => {
        ignoreCaughtError(
          'waveform in acquisition procedures',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track file missing' });
      const peaks = await trackWaveformPeaks(
        track.location,
        `${track.location}:${info.size}:${info.mtimeMs}`,
        input.buckets,
      );
      return { peaks, residency: track.residency };
    }),
  acquisitions: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (created_at, id) desc (database.md
      // §22): no OFFSET, so a new acquisition landing mid-page
      // cannot shift or duplicate rows. Page size is the caller's
      // choice (default 50, the previous fixed cap); malformed
      // cursors fail closed, never restart at page one.
      const limit = input?.limit ?? 50;
      let cursor: { createdAt: Date; id: number } | null = null;
      if (input?.cursor) {
        try {
          const decoded = decodeKeysetCursor(input.cursor);
          const id = Number(decoded.id);
          if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid pagination cursor');
          cursor = { createdAt: new Date(decoded.createdAt), id };
        } catch {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
        }
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicAcquisitions)
        .where(
          and(
            eq(musicAcquisitions.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(musicAcquisitions.createdAt, cursor.createdAt),
                  and(
                    eq(musicAcquisitions.createdAt, cursor.createdAt),
                    lt(musicAcquisitions.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(musicAcquisitions.createdAt), desc(musicAcquisitions.id))
        .limit(limit + 1);
      return musicAcquisitionsKeysetPage(rows, limit);
    }),

  // Slice 45 acquisition depth: classify + rights gate + import target
  // before any download; YouTube auto-match scoring; licence display.
  acquisitionPlan: protectedProcedure
    .input(
      z.object({
        link: z.string().max(4096),
        attested: z.boolean().default(false),
        basis: z
          .enum(['own-work', 'free-licence', 'purchased', 'public-domain'])
          .nullable()
          .default(null),
        target: z.enum(['server', 'client-folder']).default('server'),
        clientDeviceOnline: z.boolean().default(false),
        // Free-provider tracks: the licence the provider states for
        // this track (and its own downloadable flag). Only a licence
        // that clearly permits download waives attestation.
        licence: z.string().max(500).nullable().default(null),
        sourceDownloadable: z.boolean().default(false),
      }),
    )
    .query(({ input }) => {
      const classified = classifyAcquisitionLink(input.link);
      return {
        classified,
        gate: acquisitionGate(
          classified,
          { attested: input.attested, basis: input.basis },
          { licence: input.licence, sourceDownloadable: input.sourceDownloadable },
        ),
        licence:
          classified.kind === 'free-provider' && classified.provider
            ? freeProviderLicence({
                provider: classified.provider,
                licence: input.licence,
                sourceDownloadable: input.sourceDownloadable,
              })
            : null,
        importTarget: resolveImportTarget({
          requested: input.target,
          clientDeviceOnline: input.clientDeviceOnline,
        }),
        embed:
          classified.kind === 'youtube' && classified.videoId
            ? youtubeEmbedLocation(classified.videoId)
            : null,
      };
    }),
  acquisitionYoutubeMatch: protectedProcedure
    .input(
      z.object({
        track: z.object({
          artist: z.string(),
          title: z.string(),
          durationSec: z.number().nullable(),
        }),
        candidates: z
          .array(
            z.object({
              videoId: z.string(),
              title: z.string(),
              channel: z.string(),
              durationSec: z.number().nullable(),
              official: z.boolean(),
            }),
          )
          .max(50),
      }),
    )
    .query(({ input }) => scoreYoutubeCandidates(input.track, input.candidates)),
  acquisitionLicence: protectedProcedure
    .input(
      z.object({
        provider: z.enum(['jamendo', 'internet-archive', 'audius']),
        licence: z.string().max(500).nullable(),
        sourceDownloadable: z.boolean().default(false),
      }),
    )
    .query(({ input }) => freeProviderLicence(input)),
};
