import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { groupMusicFacet } from '@dockflow/client/lib/group-music-facet';
import { normalizeMusicMetadata } from '@dockflow/client/lib/normalize-music-metadata';
import { normalizeMusicMetadataPatch } from '@dockflow/client/lib/normalize-music-metadata-patch';
import { validateClientRelPath } from '@dockflow/client/lib/validate-client-rel-path';
import { validateMusicUpload } from '@dockflow/client/lib/validate-music-upload';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { MUSIC_METADATA_FIELDS } from '@dockflow/plugin-music/functions/music-metadata';
import {
  ARTIST_IMAGE_STEMS,
  FOLDER_ARTWORK_STEMS,
  normalizeExtendedMetadata,
  normalizeGenre,
  pickArtworkFilename,
  splitArtists,
} from '@dockflow/plugin-music/functions/music-metadata-depth/index';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { musicTracks } from '../db/schema';
import { effectiveHost } from '../hosts/effective-host';
import { fetchRemoteToCache } from '../hosts/fetch-remote-to-cache';
import { remoteList } from '../hosts/remote-list';
import { remoteStat } from '../hosts/remote-stat';
import { keysetPage } from '../keyset-page';
import { hostProcedure, protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { requireKeysetCursor } from '../require-keyset-cursor';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { findAudioFiles } from './find-audio-files';
import { importAudioFile } from './import-audio-file';
import { metadataUndoEntry } from './metadata-undo';
import { AUDIO_EXTENSIONS, MAX_AUDIO_BYTES, STAGING_DIR } from './music-store-constants';
import { ownedTrackIds } from './owned-track-ids';
import { trackInput } from './track-input';

/** Library residency, host import/upload, metadata and facets procedures. */
export const musicLibraryProcedures = {
  library: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(500).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (created_at, id) desc (database.md §22).
      const limit = input?.limit ?? 200;
      const cursor = requireKeysetCursor(input?.cursor);
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicTracks)
        .where(
          and(
            eq(musicTracks.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(musicTracks.createdAt, new Date(cursor.createdAt)),
                  and(
                    eq(musicTracks.createdAt, new Date(cursor.createdAt)),
                    lt(musicTracks.id, Number(cursor.id)),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(musicTracks.createdAt), desc(musicTracks.id))
        .limit(limit + 1);
      return keysetPage(rows, limit, (row) => ({
        createdAt: row.createdAt.toISOString(),
        id: String(row.id),
      }));
    }),
  addToLibrary: protectedProcedure.input(trackInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const [row] = await db
      .insert(musicTracks)
      .values({ userId: ctx.session.user.id, ...input, residency: 'remote', source: 'catalogue' })
      .returning();
    return row;
  }),
  registerClientTrack: protectedProcedure
    .input(
      trackInput.extend({
        relPath: z.string().min(1).max(1000),
        sizeBytes: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const rel = validateClientRelPath(input.relPath);
      if (!rel.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: rel.reason });
      const db = requireDb();
      const [row] = await db
        .insert(musicTracks)
        .values({
          userId: ctx.session.user.id,
          title: input.title,
          artist: input.artist,
          album: input.album,
          durationMs: input.durationMs ?? null,
          artworkUrl: input.artworkUrl ?? null,
          isrc: input.isrc ?? null,
          ...normalizeMusicMetadata(input),
          extendedMetadata: normalizeExtendedMetadata({
            artists: splitArtists(input.artist),
            genrePath: normalizeGenre(input.genre ?? '').path,
          }),
          residency: 'client',
          location: rel.path,
          sizeBytes: input.sizeBytes ?? null,
          source: 'client-device',
        })
        .returning();
      return row;
    }),
  /**
   * SSH slice 4: import audio from a file or folder on the selected
   * host (workspace path on Local, remote root-relative path on SSH).
   * Remote files materialise into the content-addressed store, so
   * playback/streaming is identical to an upload.
   */
  importFromHost: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      const trackIds: number[] = [];
      const localArtworkCache = new Map<
        string,
        { artworkPath?: string; artistImagePath?: string }
      >();
      const localFolderImages = async (fileAbs: string) => {
        const dir = path.dirname(fileAbs);
        const cached = localArtworkCache.get(dir);
        if (cached) return cached;
        const names = await readdir(dir).catch((error: unknown) => {
          ignoreCaughtError(
            'import from host in library procedures',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return [] as string[];
        });
        const artwork = pickArtworkFilename(names, FOLDER_ARTWORK_STEMS);
        const artist = pickArtworkFilename(names, ARTIST_IMAGE_STEMS);
        const found = {
          ...(artwork ? { artworkPath: path.join(dir, artwork) } : {}),
          ...(artist ? { artistImagePath: path.join(dir, artist) } : {}),
        };
        localArtworkCache.set(dir, found);
        return found;
      };
      const importOne = async (
        rel: string,
        remoteImages: { artworkRel?: string; artistRel?: string } = {},
      ) => {
        if (!AUDIO_EXTENSIONS.has(path.posix.extname(rel).toLowerCase())) return;
        let file: string;
        if (host.kind === 'ssh') {
          const fetched = await fetchRemoteToCache(host, rel, {
            cacheDir: path.join(STAGING_DIR, 'remote'),
            maxBytes: MAX_AUDIO_BYTES,
          });
          file = fetched.abs;
        } else {
          const resolved = resolveWorkspacePath(rel);
          await assertWorkspacePathAllowed(resolved.abs, { forbidInternalDirs: true });
          file = resolved.abs;
        }
        const staging = path.join(STAGING_DIR, randomUUID());
        await mkdir(staging, { recursive: true });
        try {
          const copy = path.join(staging, path.posix.basename(rel));
          await Bun.write(copy, Bun.file(file));
          let images: { artworkPath?: string; artistImagePath?: string } = {};
          if (host.kind === 'ssh') {
            const fetchImage = async (imageRel: string | undefined) => {
              if (!imageRel) return undefined;
              const fetched = await fetchRemoteToCache(host, imageRel, {
                cacheDir: path.join(STAGING_DIR, 'remote'),
                maxBytes: 16 * 1024 * 1024,
              }).catch((error: unknown) => {
                ignoreCaughtError(
                  'import from host in library procedures',
                  error,
                  'optional remote data; the fallback renders without it',
                );
                return null;
              });
              return fetched?.abs;
            };
            const artworkPath = await fetchImage(remoteImages.artworkRel);
            const artistImagePath = await fetchImage(remoteImages.artistRel);
            images = {
              ...(artworkPath ? { artworkPath } : {}),
              ...(artistImagePath ? { artistImagePath } : {}),
            };
          } else {
            images = await localFolderImages(file);
          }
          trackIds.push(
            await importAudioFile(ctx.session.user.id, copy, {
              title: path.posix.basename(rel, path.posix.extname(rel)),
              source: host.kind === 'ssh' ? 'ssh-host' : 'workspace',
              ...images,
            }),
          );
        } finally {
          await rm(staging, { recursive: true, force: true }).catch((error: unknown) => {
            ignoreCaughtError(
              'import from host in library procedures',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
        }
      };
      if (host.kind === 'ssh') {
        const info = await remoteStat(host, input.path).catch((error: unknown) => {
          ignoreCaughtError(
            'import from host in library procedures',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
          return null;
        });
        if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${input.path}` });
        const imagesFor = (dir: string, names: string[]) => {
          const artwork = pickArtworkFilename(names, FOLDER_ARTWORK_STEMS);
          const artist = pickArtworkFilename(names, ARTIST_IMAGE_STEMS);
          return {
            ...(artwork ? { artworkRel: path.posix.join(dir, artwork) } : {}),
            ...(artist ? { artistRel: path.posix.join(dir, artist) } : {}),
          };
        };
        if (!info.isDirectory) {
          const parent = path.posix.dirname(info.rel);
          const listing = await remoteList(host, parent === '.' ? '' : parent).catch(
            (error: unknown) => {
              ignoreCaughtError(
                'import from host in library procedures',
                error,
                'best-effort teardown; the primary outcome is already decided',
              );
              return null;
            },
          );
          await importOne(
            info.rel,
            listing
              ? imagesFor(
                  parent === '.' ? '' : parent,
                  listing.entries.map((e) => e.name),
                )
              : {},
          );
        } else {
          const walk = async (dir: string, depth: number): Promise<void> => {
            if (depth > 6 || trackIds.length >= 500) return;
            const listing = await remoteList(host, dir);
            const images = imagesFor(
              dir,
              listing.entries.map((entry) => entry.name),
            );
            for (const entry of listing.entries) {
              if (entry.type === 'directory') await walk(entry.path, depth + 1);
              else await importOne(entry.path, images);
            }
          };
          await walk(info.rel, 0);
        }
      } else {
        const { abs } = resolveWorkspacePath(input.path);
        await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
        const info = await stat(abs).catch((error: unknown) => {
          ignoreCaughtError(
            'import from host in library procedures',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return null;
        });
        if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${input.path}` });
        if (info.isDirectory()) {
          for (const file of (await findAudioFiles(abs)).slice(0, 500)) {
            const rel = path.relative(process.cwd(), file);
            await importOne(rel);
          }
        } else {
          await importOne(input.path);
        }
      }
      if (!trackIds.length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No audio files found there' });
      return { trackIds };
    }),
  uploadToLibrary: hostProcedure
    .input(
      z.object({ filename: z.string().min(1).max(500), base64: z.string().max(64 * 1024 * 1024) }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = Buffer.from(input.base64, 'base64');
      const verdict = validateMusicUpload({
        filename: input.filename,
        sizeBytes: bytes.length,
        header: bytes.subarray(0, 64),
      });
      if (!verdict.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: verdict.reason });
      const staging = path.join(STAGING_DIR, randomUUID());
      await mkdir(staging, { recursive: true });
      try {
        const safeName = path.basename(input.filename);
        const file = path.join(staging, safeName);
        await Bun.write(file, bytes);
        const trackId = await importAudioFile(ctx.session.user.id, file, {
          title: path.basename(safeName, path.extname(safeName)),
          source: 'upload',
        });
        return { trackId };
      } finally {
        await rm(staging, { recursive: true, force: true }).catch((error: unknown) => {
          ignoreCaughtError(
            'upload to library in library procedures',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
      }
    }),
  removeFromLibrary: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(musicTracks)
        .where(and(eq(musicTracks.id, input.id), eq(musicTracks.userId, ctx.session.user.id)));
      return { ok: true };
    }),
  toggleFavourite: protectedProcedure
    .input(z.object({ id: z.number().int(), favourite: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .update(musicTracks)
        .set({ favourite: input.favourite })
        .where(and(eq(musicTracks.id, input.id), eq(musicTracks.userId, ctx.session.user.id)));
      return { ok: true };
    }),
  updateTrackMetadata: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.number().int()).min(1).max(500),
        patch: z.partialRecord(
          z.enum(MUSIC_METADATA_FIELDS),
          z.union([z.string().max(20000), z.number(), z.boolean(), z.null()]),
        ),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const ids = await ownedTrackIds(ctx.session.user.id, input.ids);
      if (!ids.length) throw new TRPCError({ code: 'NOT_FOUND', message: 'Tracks not found' });
      const patch = normalizeMusicMetadataPatch(input.patch);
      if (!Object.keys(patch).length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No metadata changes' });
      const db = requireDb();
      const before = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.userId, ctx.session.user.id), inArray(musicTracks.id, ids)));
      const undo = before.map(metadataUndoEntry);
      const coreFields = new Set([
        'title',
        'artist',
        'album',
        'albumArtist',
        'composer',
        'genre',
        'year',
        'trackNo',
        'discNo',
        'rating',
        'bpm',
        'musicalKey',
        'isrc',
        'artworkUrl',
      ]);
      const nullableCore = new Set(['year', 'trackNo', 'discNo', 'bpm', 'isrc', 'artworkUrl']);
      const corePatch: Record<string, unknown> = {};
      const extendedPatch: Record<string, unknown> = {};
      for (const [field, value] of Object.entries(patch)) {
        if (coreFields.has(field)) {
          corePatch[field] = value == null && !nullableCore.has(field) ? '' : value;
        } else if (field === 'artists') {
          extendedPatch.artists = splitArtists(typeof value === 'string' ? value : '');
        } else {
          extendedPatch[field] = value;
        }
      }
      const rows = [];
      for (const track of before) {
        const extended = normalizeExtendedMetadata({
          ...normalizeExtendedMetadata(track.extendedMetadata),
          ...extendedPatch,
          ...(typeof corePatch.artist === 'string' && !('artists' in extendedPatch)
            ? { artists: splitArtists(corePatch.artist) }
            : {}),
          ...(typeof corePatch.genre === 'string'
            ? { genrePath: normalizeGenre(corePatch.genre).path }
            : {}),
        });
        const [row] = await db
          .update(musicTracks)
          .set({ ...corePatch, extendedMetadata: extended })
          .where(and(eq(musicTracks.id, track.id), eq(musicTracks.userId, ctx.session.user.id)))
          .returning();
        if (row) rows.push(row);
      }
      return { updated: rows.length, tracks: rows, undo };
    }),
  metadataFacets: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const tracks = await db
      .select()
      .from(musicTracks)
      .where(eq(musicTracks.userId, ctx.session.user.id));
    const summarise = (facet: 'genre' | 'composer' | 'year' | 'decade') =>
      groupMusicFacet(tracks, facet).map((group) => ({
        label: group.label,
        trackIds: group.tracks.map((track) => track.id),
        count: group.tracks.length,
        totalDurationMs: group.totalDurationMs,
      }));
    return {
      genres: summarise('genre'),
      composers: summarise('composer'),
      years: summarise('year'),
      decades: summarise('decade'),
    };
  }),
};
