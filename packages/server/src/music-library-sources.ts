import { musicTracks } from '@dockflow/client/db/schema';
import { classifyIngestFiles } from '@dockflow/client/lib/classify-ingest-files';
import { coalesceWatchEvents } from '@dockflow/client/lib/coalesce-watch-events';
import { libraryShareAccess } from '@dockflow/client/lib/library-share-access';
import { librarySourceCatalogue } from '@dockflow/client/lib/library-source-catalogue';
import { LIBRARY_SOURCE_KINDS } from '@dockflow/client/lib/music-library-sources';
import { scanProgress } from '@dockflow/client/lib/music-library-sources-scan-progress';
import { planChunkedUpload } from '@dockflow/client/lib/plan-chunked-upload';
import { planIncrementalScan } from '@dockflow/client/lib/plan-incremental-scan';
import { validateRemoteSource } from '@dockflow/client/lib/validate-remote-source';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Library sources & ingestion (slice 39,
 * .agents/notes/plans/music-library-sources.md). All auto-projected as MCP
 * tools; catalogue counts are scoped to the caller's own library.
 */

const manifestEntry = z.object({
  path: z.string().max(1024),
  sizeBytes: z.number().min(0),
  modifiedMs: z.number().min(0),
  hash: z.string().max(128).optional(),
});

export const musicLibrarySourceProcedures = {
  librarySourceCatalogue: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const tracks = await db
      .select({ source: musicTracks.source, residency: musicTracks.residency })
      .from(musicTracks)
      .where(eq(musicTracks.userId, ctx.session.user.id));
    const bySource: Record<string, number> = {};
    const byResidency: Record<string, number> = {};
    for (const track of tracks) {
      bySource[track.source] = (bySource[track.source] ?? 0) + 1;
      byResidency[track.residency] = (byResidency[track.residency] ?? 0) + 1;
    }
    return { sources: librarySourceCatalogue(), totalTracks: tracks.length, bySource, byResidency };
  }),
  classifyIngest: protectedProcedure
    .input(z.object({ names: z.array(z.string().max(1024)).max(5000) }))
    .query(({ input }) => classifyIngestFiles(input.names)),
  planLibraryScan: protectedProcedure
    .input(
      z.object({
        previous: z.array(manifestEntry).max(200_000),
        current: z.array(manifestEntry).max(200_000),
        mode: z.enum(['incremental', 'full']).optional(),
        cap: z.number().int().min(1).max(10_000).optional(),
      }),
    )
    .query(({ input }) =>
      planIncrementalScan(input.previous, input.current, input.mode ?? 'incremental', input.cap),
    ),
  watchPlan: protectedProcedure
    .input(
      z.object({
        events: z
          .array(
            z.object({
              path: z.string().max(1024),
              type: z.enum(['add', 'change', 'remove', 'rename']),
              toPath: z.string().max(1024).optional(),
              atMs: z.number().min(0),
            }),
          )
          .max(50_000),
        debounceMs: z.number().int().min(0).max(60_000).optional(),
      }),
    )
    .query(({ input }) => coalesceWatchEvents(input.events, input.debounceMs ?? 1500)),
  scanProgress: protectedProcedure
    .input(
      z.object({
        done: z.number().int().min(0),
        total: z.number().int().min(0),
        startedAtMs: z.number().min(0),
        errors: z.number().int().min(0).optional(),
      }),
    )
    .query(({ input }) => scanProgress(input)),
  uploadPlan: protectedProcedure
    .input(
      z.object({
        sizeBytes: z.number().int().min(0).max(2_000_000_000),
        chunkBytes: z
          .number()
          .int()
          .min(1024)
          .max(64 * 1024 * 1024)
          .optional(),
        received: z
          .array(z.object({ start: z.number().min(0), end: z.number().min(0) }))
          .max(10_000)
          .optional(),
      }),
    )
    .query(({ input }) => planChunkedUpload(input)),
  validateRemoteSource: protectedProcedure
    .input(
      z.object({
        kind: z.enum(LIBRARY_SOURCE_KINDS),
        url: z.string().max(1024).optional(),
        username: z.string().max(200).optional(),
        password: z.string().max(500).optional(),
        bucket: z.string().max(255).optional(),
        region: z.string().max(64).optional(),
        prefix: z.string().max(512).optional(),
        path: z.string().max(1024).optional(),
      }),
    )
    .mutation(({ input }) => {
      const { kind, ...config } = input;
      return validateRemoteSource(kind, config);
    }),
  libraryShareAccess: protectedProcedure
    .input(
      z.object({
        ownerId: z.string().max(200),
        role: z.enum(['viewer', 'player', 'editor']).nullable().optional(),
      }),
    )
    .query(({ ctx, input }) =>
      libraryShareAccess({
        ownerId: input.ownerId,
        viewerId: ctx.session.user.id,
        role: input.role ?? null,
      }),
    ),
};
