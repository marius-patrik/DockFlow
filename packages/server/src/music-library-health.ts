import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { musicPlaylists, musicTracks } from '@dockflow/client/db/schema';
import { buildLibraryBackup } from '@dockflow/client/lib/build-library-backup';
import { classifyTrackHealth } from '@dockflow/client/lib/classify-track-health';
import { duplicateGroups } from '@dockflow/client/lib/duplicate-groups';
import type {
  HealthTrack,
  LibraryBackup,
  RelinkCandidate,
  TrackFileState,
} from '@dockflow/client/lib/music-library-health';
import { objectBasename } from '@dockflow/client/lib/object-basename';
import { parseLibraryBackup } from '@dockflow/client/lib/parse-library-backup';
import { relinkSuggestions } from '@dockflow/client/lib/relink-suggestions';
import { restorePlan } from '@dockflow/client/lib/restore-plan';
import { sourceUsage } from '@dockflow/client/lib/source-usage';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { musicPlaylists, musicTracks } from './db/schema';
import { OBJECTS_DIR } from './music/music-store-constants';
import { probeAudio } from './music/probe-audio';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music library health (slice 30, contract
 * .agents/notes/requirements/music-library-health.md): duplicate groups with a
 * keep-best resolve, missing-server-object detection with relink
 * suggestions from orphan objects, corrupt quarantine, per-source
 * usage against a quota, and backup/restore of tracks + playlists.
 * Every procedure auto-projects as an MCP tool; the destructive ones
 * are confirmation-gated in classify-tool.
 */

type TrackRow = typeof musicTracks.$inferSelect;

function toHealthTrack(row: TrackRow): HealthTrack {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationMs: row.durationMs,
    isrc: row.isrc,
    residency: row.residency,
    location: row.location,
    format: row.format,
    sizeBytes: row.sizeBytes,
    source: row.source,
    favourite: row.favourite,
    rating: row.rating,
    artworkUrl: row.artworkUrl,
  };
}

async function userTracks(userId: string): Promise<TrackRow[]> {
  const db = requireDb();
  return db.select().from(musicTracks).where(eq(musicTracks.userId, userId)).limit(5000);
}

async function fileState(location: string | null, deepProbe: boolean): Promise<TrackFileState> {
  if (!location) return { exists: false, sizeBytes: null };
  const info = await stat(location).catch((error: unknown) => {
    ignoreCaughtError(
      'file state in music library health',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (!info?.isFile()) return { exists: false, sizeBytes: null };
  if (!deepProbe || info.size === 0) return { exists: true, sizeBytes: info.size };
  const probe = await probeAudio(location).catch((error: unknown) => {
    ignoreCaughtError(
      'info in music library health',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  return {
    exists: true,
    sizeBytes: info.size,
    probeOk: probe != null,
    ...(probe ? {} : { probeError: 'ffprobe found no audio stream' }),
  };
}

/** Objects in the store no track of this account references. */
async function orphanObjects(rows: TrackRow[]): Promise<RelinkCandidate[]> {
  const referenced = new Set(
    rows.map((row) => objectBasename(row.location)).filter((name): name is string => Boolean(name)),
  );
  const names = await readdir(OBJECTS_DIR).catch((error: unknown) => {
    ignoreCaughtError(
      'orphan objects in music library health',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [] as string[];
  });
  const orphans: RelinkCandidate[] = [];
  for (const name of names.slice(0, 2000)) {
    if (referenced.has(name)) continue;
    const info = await stat(path.join(OBJECTS_DIR, name)).catch((error: unknown) => {
      ignoreCaughtError(
        'names in music library health',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (info?.isFile()) orphans.push({ objectName: name, sizeBytes: info.size });
  }
  return orphans;
}

/** Delete object bytes only when no remaining track references them. */
async function deleteUnsharedObjects(userId: string, locations: Array<string | null>) {
  const db = requireDb();
  const remaining = await db
    .select({ location: musicTracks.location })
    .from(musicTracks)
    .where(eq(musicTracks.userId, userId));
  const stillUsed = new Set(remaining.map((row) => row.location).filter(Boolean));
  for (const location of locations) {
    if (!location || stillUsed.has(location)) continue;
    // Only ever delete inside the content-addressed store.
    if (path.dirname(path.resolve(location)) !== path.resolve(OBJECTS_DIR)) continue;
    await rm(location, { force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'still used in music library health',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}

export const musicLibraryHealthProcedures = {
  libraryHealth: protectedProcedure
    .input(
      z
        .object({
          quotaBytes: z.number().int().min(0).max(10_000_000_000_000).optional(),
          deepProbe: z.boolean().optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const rows = await userTracks(ctx.session.user.id);
      const tracks = rows.map(toHealthTrack);
      const deepProbe = input?.deepProbe ?? false;
      let probesLeft = deepProbe ? 200 : 0;
      const health = [];
      for (const track of tracks) {
        const probe = probesLeft > 0 && track.residency === 'server';
        if (probe) probesLeft -= 1;
        health.push(classifyTrackHealth(track, await fileState(track.location, probe)));
      }
      const byId = new Map(tracks.map((track) => [track.id, track]));
      const orphans = await orphanObjects(rows);
      const missing = health
        .filter((entry) => entry.state === 'missing')
        .map((entry) => {
          const track = byId.get(entry.trackId);
          return {
            track,
            reasons: entry.reasons,
            suggestions: track ? relinkSuggestions(track, orphans) : [],
          };
        });
      const quarantine = health
        .filter((entry) => entry.state === 'corrupt')
        .map((entry) => ({ track: byId.get(entry.trackId), reasons: entry.reasons }));
      const duplicates = duplicateGroups(tracks).map((group) => ({
        ...group,
        tracks: group.trackIds.map((id) => byId.get(id)).filter(Boolean),
      }));
      return {
        summary: {
          total: tracks.length,
          ok: health.filter((entry) => entry.state === 'ok').length,
          missing: missing.length,
          corrupt: quarantine.length,
          remote: health.filter((entry) => entry.state === 'remote').length,
          clientUnverified: health.filter((entry) => entry.state === 'client-unverified').length,
          duplicateGroups: duplicates.length,
          reclaimableBytes: duplicates.reduce((sum, group) => sum + group.reclaimableBytes, 0),
          orphanObjects: orphans.length,
          deepProbed: deepProbe,
        },
        duplicates,
        missing,
        quarantine,
        usage: sourceUsage(tracks, input?.quotaBytes ?? null),
      };
    }),

  resolveDuplicates: protectedProcedure
    .input(
      z.object({
        keepTrackId: z.number().int(),
        removeTrackIds: z.array(z.number().int()).min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      const removeIds = [...new Set(input.removeTrackIds)].filter((id) => id !== input.keepTrackId);
      const rows = await db
        .select()
        .from(musicTracks)
        .where(
          and(
            eq(musicTracks.userId, userId),
            inArray(musicTracks.id, [input.keepTrackId, ...removeIds]),
          ),
        );
      const keep = rows.find((row) => row.id === input.keepTrackId);
      const remove = rows.filter((row) => removeIds.includes(row.id));
      if (!keep || remove.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Tracks not found in your library' });
      }
      // Favourite/rating survive on the keeper.
      await db
        .update(musicTracks)
        .set({
          favourite: keep.favourite || remove.some((row) => row.favourite),
          rating: Math.max(keep.rating, ...remove.map((row) => row.rating)),
        })
        .where(eq(musicTracks.id, keep.id));
      // Playlist references rewrite to the keeper, deduped in place.
      const playlists = await db
        .select()
        .from(musicPlaylists)
        .where(eq(musicPlaylists.userId, userId));
      for (const playlist of playlists) {
        const ids = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
        if (!ids.some((id) => removeIds.includes(id))) continue;
        const rewritten = [...new Set(ids.map((id) => (removeIds.includes(id) ? keep.id : id)))];
        await db
          .update(musicPlaylists)
          .set({ trackIds: rewritten, updatedAt: new Date() })
          .where(eq(musicPlaylists.id, playlist.id));
      }
      await db
        .delete(musicTracks)
        .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, removeIds)));
      await deleteUnsharedObjects(
        userId,
        remove.map((row) => row.location),
      );
      return { keptTrackId: keep.id, removed: remove.length };
    }),

  relinkTrack: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        objectName: z.string().min(1).max(300),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      // Basename only: relinking never points outside the object store.
      const objectName = objectBasename(input.objectName);
      if (!objectName || objectName !== input.objectName) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object name must be a basename' });
      }
      const location = path.join(OBJECTS_DIR, objectName);
      const info = await stat(location).catch((error: unknown) => {
        ignoreCaughtError(
          'relink track in music library health',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (!info?.isFile() || info.size === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found in the store' });
      }
      const probe = await probeAudio(location).catch((error: unknown) => {
        ignoreCaughtError(
          'relink track in music library health',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (!probe) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not readable audio' });
      }
      const [row] = await db
        .update(musicTracks)
        .set({
          residency: 'server',
          location,
          sizeBytes: info.size,
          format: probe.format ?? path.extname(objectName).slice(1),
          durationMs: probe.durationMs ?? undefined,
        })
        .where(and(eq(musicTracks.id, input.trackId), eq(musicTracks.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      return row;
    }),

  removeQuarantined: protectedProcedure
    .input(z.object({ trackIds: z.array(z.number().int()).min(1).max(500) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      const rows = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, input.trackIds)));
      if (rows.length === 0) return { removed: 0 };
      await db.delete(musicTracks).where(
        and(
          eq(musicTracks.userId, userId),
          inArray(
            musicTracks.id,
            rows.map((row) => row.id),
          ),
        ),
      );
      await deleteUnsharedObjects(
        userId,
        rows.map((row) => row.location),
      );
      return { removed: rows.length };
    }),

  backupLibrary: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await userTracks(ctx.session.user.id);
    const playlists = await db
      .select()
      .from(musicPlaylists)
      .where(eq(musicPlaylists.userId, ctx.session.user.id));
    return buildLibraryBackup(
      rows.map((row) => ({
        ...toHealthTrack(row),
        albumArtist: row.albumArtist,
        composer: row.composer,
        genre: row.genre,
        year: row.year,
        trackNo: row.trackNo,
        discNo: row.discNo,
      })),
      playlists.map((playlist) => ({
        name: playlist.name,
        kind: playlist.kind,
        trackIds: Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [],
        rules: playlist.rules,
      })),
      new Date().toISOString(),
    );
  }),

  restoreLibrary: protectedProcedure
    .input(z.object({ backup: z.unknown() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      let backup: LibraryBackup;
      try {
        backup = parseLibraryBackup(input.backup);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Invalid backup',
        });
      }
      const existing = await userTracks(userId);
      const plan = restorePlan(backup, existing.map(toHealthTrack));
      const idByKey: Record<string, number> = { ...plan.existingByKey };
      let relinked = 0;
      for (const track of plan.create) {
        let location: string | null = null;
        let residency = 'remote';
        if (track.objectName) {
          const candidate = path.join(OBJECTS_DIR, track.objectName);
          const info = await stat(candidate).catch((error: unknown) => {
            ignoreCaughtError(
              'restore library in music library health',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return null;
          });
          if (info?.isFile() && info.size > 0) {
            location = candidate;
            residency = 'server';
            relinked += 1;
          }
        }
        const [row] = await db
          .insert(musicTracks)
          .values({
            userId,
            title: track.title,
            artist: track.artist,
            album: track.album,
            durationMs: track.durationMs,
            isrc: track.isrc,
            artworkUrl: track.artworkUrl,
            residency,
            location,
            format: track.format,
            sizeBytes: track.sizeBytes,
            source: 'backup-restore',
            favourite: track.favourite,
            rating: track.rating,
            albumArtist: track.albumArtist,
            composer: track.composer,
            genre: track.genre,
            year: track.year,
            trackNo: track.trackNo,
            discNo: track.discNo,
          })
          .returning({ id: musicTracks.id });
        if (row) idByKey[track.key] = row.id;
      }
      const existingPlaylists = await db
        .select()
        .from(musicPlaylists)
        .where(eq(musicPlaylists.userId, userId));
      let playlistsCreated = 0;
      let playlistsSkipped = 0;
      for (const playlist of backup.playlists) {
        const trackIds = [
          ...new Set(
            playlist.trackKeys
              .map((key) => idByKey[key])
              .filter((id): id is number => typeof id === 'number'),
          ),
        ];
        const identical = existingPlaylists.some((candidate) => {
          const ids = Array.isArray(candidate.trackIds) ? (candidate.trackIds as number[]) : [];
          return (
            candidate.name === playlist.name &&
            ids.length === trackIds.length &&
            ids.every((id, index) => id === trackIds[index])
          );
        });
        if (identical) {
          playlistsSkipped += 1;
          continue;
        }
        await db.insert(musicPlaylists).values({
          userId,
          name: playlist.name,
          kind: playlist.kind,
          trackIds,
          rules: playlist.kind === 'smart' ? (playlist.rules as object | null) : null,
        });
        playlistsCreated += 1;
      }
      return {
        created: plan.create.length,
        skipped: plan.skipped,
        relinked,
        playlistsCreated,
        playlistsSkipped,
      };
    }),
};
