/**
 * Music slice 27: settings depth server procedures
 * (.agents/notes/plans/music-settings-depth.md). Library-root status through
 * the shared workspace guard (host-gated, like every filesystem
 * root), and autoplay-similar ranking over the owned library.
 * Every procedure auto-projects as an MCP tool.
 */
import { stat } from 'node:fs/promises';
import { musicTracks } from '@dockflow/client/db/schema';
import { filterExplicit } from '@dockflow/client/lib/filter-explicit';
import { rankSimilarTracks } from '@dockflow/client/lib/rank-similar-tracks';
import { validateLibraryRootPath } from '@dockflow/client/lib/validate-library-root-path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { findAudioFiles } from './music/find-audio-files';
import { hostProcedure, protectedProcedure } from './procedure';
import { requireDb } from './require-db';
import { resolveWorkspacePath } from './resolve-workspace-path';

export const musicSettingsDepthProcedures = {
  /** Validate a library root and report what a scan would find. */
  libraryRootStatus: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const valid = validateLibraryRootPath(input.path);
      if (!valid.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: valid.reason });
      const { abs } = resolveWorkspacePath(valid.path);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch((error: unknown) => {
        ignoreCaughtError(
          'library root status in music settings depth',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (!info) return { path: valid.path, exists: false, isDirectory: false, audioFiles: 0 };
      if (!info.isDirectory()) {
        return { path: valid.path, exists: true, isDirectory: false, audioFiles: 0 };
      }
      const files = await findAudioFiles(abs);
      return { path: valid.path, exists: true, isDirectory: true, audioFiles: files.length };
    }),

  /**
   * Autoplay continuation: owned playable tracks similar to the seed
   * tracks (queue tail), ranked with reasons. Seeds and excluded ids
   * never return; the explicit filter applies when requested.
   */
  autoplaySimilar: protectedProcedure
    .input(
      z.object({
        seedTrackIds: z.array(z.number().int()).max(50).default([]),
        excludeTrackIds: z.array(z.number().int()).max(1000).default([]),
        limit: z.number().int().min(1).max(50).default(20),
        hideExplicit: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicTracks)
        .where(eq(musicTracks.userId, ctx.session.user.id))
        .limit(5000);
      const playable = rows.filter((row) => row.residency === 'server' || Boolean(row.previewUrl));
      const seeds = playable.filter((row) => input.seedTrackIds.includes(row.id));
      const candidates = filterExplicit(playable, input.hideExplicit);
      return rankSimilarTracks(seeds, candidates, {
        excludeIds: input.excludeTrackIds,
        limit: input.limit,
      }).map(({ track, score, reasons }) => ({
        track: {
          id: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          artworkUrl: track.artworkUrl,
          previewUrl: track.previewUrl,
          durationMs: track.durationMs,
          residency: track.residency,
        },
        score,
        reasons,
      }));
    }),
};
