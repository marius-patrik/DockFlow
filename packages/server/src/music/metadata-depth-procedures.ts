import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { musicTracks } from '@dockflow/client/db/schema';
import {
  type ExtendedMusicMetadata,
  filenameFromMetadata,
  genreTree,
  metadataConflicts,
  metadataFromFilenamePattern,
  normalizeExtendedMetadata,
  normalizeGenre,
  parseMusicBrainzRecordingSearch,
  splitArtists,
} from '@dockflow/client/lib/music-metadata-depth/index';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { fetchUpstream } from '../fetch-upstream';
import { hostProcedure, protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { artworkObjectPath } from './artwork-object-path';
import { MAX_ARTWORK_BYTES } from './artwork-store';
import { databaseMetadataMap } from './database-metadata-map';
import { fileMetadataSnapshot } from './file-metadata-snapshot';
import { metadataUndoEntry, metadataUndoEntrySchema } from './metadata-undo';
import { OBJECTS_DIR, STAGING_DIR } from './music-store-constants';
import { ownedTrackIds } from './owned-track-ids';
import { parseMetadataFieldMap } from './parse-metadata-field-map';
import { probeAudio } from './probe-audio';
import { runCommand } from './run-command';
import { storeArtworkBytes } from './store-artwork-bytes';

type TrackRow = typeof musicTracks.$inferSelect;

const MB_UA: [string, string][] = [
  ['user-agent', 'Dockflow/0.1 (music metadata; https://musicbrainz.org)'],
  ['accept', 'application/json'],
];

async function ownedTracks(userId: string, ids: number[]): Promise<TrackRow[]> {
  const owned = await ownedTrackIds(userId, ids);
  if (!owned.length) throw new TRPCError({ code: 'NOT_FOUND', message: 'Tracks not found' });
  const db = requireDb();
  const rows = await db
    .select()
    .from(musicTracks)
    .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, owned)));
  return ids
    .map((id) => rows.find((row) => row.id === id))
    .filter((row): row is TrackRow => Boolean(row));
}

function serverFile(track: TrackRow): string | null {
  if (track.residency !== 'server' || !track.location) return null;
  const resolved = path.resolve(track.location);
  return resolved.startsWith(`${path.resolve(OBJECTS_DIR)}${path.sep}`) ? resolved : null;
}

const WRITEABLE_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.aac',
  '.flac',
  '.ogg',
  '.oga',
  '.opus',
  '.wav',
  '.aiff',
  '.aif',
  '.webm',
  '.mka',
  '.wma',
  '.ape',
  '.wv',
  '.tta',
  '.mpc',
  '.dsf',
  '.dff',
  '.mp4',
]);

function tagArguments(track: TrackRow, extended: ExtendedMusicMetadata): string[] {
  const pairs: Array<[string, string]> = [
    ['title', track.title],
    ['artist', track.artist],
    ['album', track.album],
    ['album_artist', track.albumArtist],
    ['composer', track.composer],
    ['genre', track.genre],
    ['date', track.year ? String(track.year) : ''],
    ['track', track.trackNo ? String(track.trackNo) : ''],
    ['disc', track.discNo ? String(track.discNo) : ''],
    ['rating', track.rating ? String(track.rating) : ''],
    ['bpm', track.bpm ? String(track.bpm) : ''],
    ['initialkey', track.musicalKey],
    ['isrc', track.isrc ?? ''],
    ['barcode', extended.barcode],
    ['catalognumber', extended.catalogueNumber],
    ['label', extended.label],
    ['copyright', extended.copyright],
    ['compilation', extended.compilation ? '1' : ''],
    ['work', extended.work],
    ['movement', extended.movement],
    ['conductor', extended.conductor],
    ['orchestra', extended.orchestra],
    ['soloist', extended.soloist],
    ['artistsort', extended.artistSort],
    ['albumsort', extended.albumSort],
    ['titlesort', extended.titleSort],
    ['musicbrainz_recordingid', extended.musicBrainzRecordingId],
    ['musicbrainz_albumid', extended.musicBrainzReleaseId],
    ['musicbrainz_artistid', extended.musicBrainzArtistId],
    ['lyrics', extended.lyrics],
    [
      'replaygain_track_gain',
      extended.replayGainTrackGainDb == null ? '' : `${extended.replayGainTrackGainDb} dB`,
    ],
    [
      'replaygain_track_peak',
      extended.replayGainTrackPeak == null ? '' : String(extended.replayGainTrackPeak),
    ],
    [
      'replaygain_album_gain',
      extended.replayGainAlbumGainDb == null ? '' : `${extended.replayGainAlbumGainDb} dB`,
    ],
    [
      'replaygain_album_peak',
      extended.replayGainAlbumPeak == null ? '' : String(extended.replayGainAlbumPeak),
    ],
    ['play_count', extended.tagPlayCount ? String(extended.tagPlayCount) : ''],
  ];
  return pairs.flatMap(([key, value]) => ['-metadata', `${key}=${value}`]);
}

/**
 * Copy-on-write tag/artwork remux: ffmpeg stream-copies into a staging
 * file, which becomes a new content-addressed object. The previous
 * object is never mutated, so tracks sharing it keep their file.
 */
export async function remuxTrack(
  track: TrackRow,
  options: { artworkObject?: string | undefined; removeArtwork?: boolean | undefined } = {},
): Promise<{ location: string; sizeBytes: number; format: string | null }> {
  const source = serverFile(track);
  if (!source) throw new Error('Track has no server file to write tags into');
  const ext = path.extname(source).toLowerCase();
  if (!WRITEABLE_EXTENSIONS.has(ext)) {
    throw new Error(`Tag write-back is not supported for ${ext || 'this container'}`);
  }
  const extended = normalizeExtendedMetadata(track.extendedMetadata);
  const artworkPath = options.artworkObject ? artworkObjectPath(options.artworkObject) : null;
  if (options.artworkObject && !artworkPath) throw new Error('Artwork object is missing');
  await mkdir(STAGING_DIR, { recursive: true });
  const staging = path.join(STAGING_DIR, `${randomUUID()}${ext}`);
  const args = [
    process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    source,
    ...(artworkPath ? ['-i', artworkPath] : []),
  ];
  if (artworkPath) {
    args.push('-map', '0:a', '-map', '1:v', '-c', 'copy', '-disposition:v:0', 'attached_pic');
  } else if (options.removeArtwork) {
    args.push('-map', '0:a', '-c', 'copy');
  } else {
    args.push('-map', '0', '-c', 'copy');
  }
  args.push('-map_metadata', '0', ...tagArguments(track, extended));
  if (ext === '.mp3') args.push('-id3v2_version', '4');
  if (ext === '.m4a' || ext === '.mp4') args.push('-movflags', '+faststart+use_metadata_tags');
  args.push(staging);
  try {
    const result = await runCommand(args, 120_000);
    if (result.code !== 0) {
      throw new Error(
        `ffmpeg could not write tags into ${ext}: ${result.stderr.trim().slice(0, 300)}`,
      );
    }
    const probe = await probeAudio(staging);
    if (!probe) throw new Error('Written file did not probe as audio');
    const bytes = new Uint8Array(await Bun.file(staging).arrayBuffer());
    const hash = createHash('sha256').update(bytes).digest('hex');
    await mkdir(OBJECTS_DIR, { recursive: true });
    const objectPath = path.join(OBJECTS_DIR, `${hash}${ext}`);
    if (await Bun.file(objectPath).exists()) {
      await rm(staging, { force: true });
    } else {
      await rename(staging, objectPath);
    }
    const info = await stat(objectPath);
    return { location: objectPath, sizeBytes: info.size, format: probe.format ?? ext.slice(1) };
  } catch (error) {
    await rm(staging, { force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'remux track in metadata depth procedures',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    throw error;
  }
}

async function applyRemux(
  userId: string,
  track: TrackRow,
  options: { artworkObject?: string | undefined; removeArtwork?: boolean | undefined },
  extendedPatch: Partial<ExtendedMusicMetadata> = {},
) {
  const written = await remuxTrack(track, options);
  const probe = await probeAudio(written.location);
  const db = requireDb();
  const extended = normalizeExtendedMetadata({
    ...normalizeExtendedMetadata(track.extendedMetadata),
    ...extendedPatch,
  });
  const [row] = await db
    .update(musicTracks)
    .set({
      location: written.location,
      sizeBytes: written.sizeBytes,
      format: written.format,
      extendedMetadata: extended,
      fileMetadata: probe ? fileMetadataSnapshot(probe) : track.fileMetadata,
    })
    .where(and(eq(musicTracks.id, track.id), eq(musicTracks.userId, userId)))
    .returning();
  return row;
}

async function musicBrainzJson(url: string): Promise<unknown> {
  const result = await fetchUpstream(url, {
    headers: MB_UA,
    maxBytes: 4 * 1024 * 1024,
    timeoutMs: 20_000,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `MusicBrainz answered ${result.status}`,
    });
  }
  return JSON.parse(Buffer.from(result.body).toString('utf8')) as unknown;
}

/** Metadata & artwork depth (slice 29, .agents/notes/plans/music-metadata-depth.md). */
export const musicMetadataDepthProcedures = {
  trackMetadataDetail: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const [track] = await ownedTracks(ctx.session.user.id, [input.id]);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      const extended = normalizeExtendedMetadata(track.extendedMetadata);
      const file = serverFile(track);
      const probe = file ? await probeAudio(file) : null;
      const fileMetadata =
        track.fileMetadata && typeof track.fileMetadata === 'object'
          ? (track.fileMetadata as Record<string, unknown>)
          : null;
      return {
        track,
        extended,
        fileMetadata,
        conflicts: metadataConflicts(
          parseMetadataFieldMap(fileMetadata),
          databaseMetadataMap(track),
        ),
        pictures: probe?.pictures ?? [],
        splitArtists: splitArtists(track.artist),
        genre: normalizeGenre(track.genre),
        artistImageUrl: extended.artistImageObject ? `/api/music/artwork/${track.id}/artist` : null,
        filenamePreview: filenameFromMetadata(
          '%albumartist%/%album%/%disc%-%track% %artist% - %title%',
          {
            artist: track.artist,
            albumArtist: track.albumArtist,
            album: track.album,
            title: track.title,
            composer: track.composer,
            genre: track.genre,
            year: track.year,
            trackNo: track.trackNo,
            discNo: track.discNo,
          },
        ),
      };
    }),

  refreshTrackFileMetadata: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        apply: z.enum(['none', 'fill-missing', 'file-wins']).default('none'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [track] = await ownedTracks(ctx.session.user.id, [input.id]);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      const file = serverFile(track);
      if (!file) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Only server-resident tracks have a file to re-read',
        });
      }
      const probe = await probeAudio(file);
      if (!probe) throw new TRPCError({ code: 'BAD_REQUEST', message: 'File did not probe' });
      const snapshot = fileMetadataSnapshot(probe);
      const undo = [metadataUndoEntry(track)];
      const db = requireDb();
      if (input.apply === 'none') {
        await db
          .update(musicTracks)
          .set({ fileMetadata: snapshot })
          .where(eq(musicTracks.id, track.id));
        return {
          fileMetadata: snapshot,
          conflicts: metadataConflicts(databaseMetadataMap(track), snapshot),
          applied: false,
          undo: [],
        };
      }
      const database = databaseMetadataMap(track);
      const empty = (value: unknown) =>
        value == null ||
        value === '' ||
        value === 0 ||
        value === false ||
        (Array.isArray(value) && value.length === 0);
      const take = (field: string) =>
        input.apply === 'file-wins' ? !empty(snapshot[field]) : empty(database[field]);
      const corePatch: Record<string, unknown> = {};
      for (const field of [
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
      ]) {
        if (take(field)) corePatch[field] = snapshot[field];
      }
      const extended = normalizeExtendedMetadata(track.extendedMetadata);
      const extendedPatch: Record<string, unknown> = {};
      for (const field of Object.keys(probe.extended)) {
        if (
          ['artworkSource', 'artworkObject', 'artistImageObject', 'bookletObjects'].includes(field)
        )
          continue;
        if (take(field)) extendedPatch[field] = snapshot[field];
      }
      const [row] = await db
        .update(musicTracks)
        .set({
          ...corePatch,
          extendedMetadata: normalizeExtendedMetadata({ ...extended, ...extendedPatch }),
          fileMetadata: snapshot,
        })
        .where(and(eq(musicTracks.id, track.id), eq(musicTracks.userId, ctx.session.user.id)))
        .returning();
      return {
        fileMetadata: snapshot,
        conflicts: row
          ? metadataConflicts(databaseMetadataMap(row), snapshot)
          : metadataConflicts(database, snapshot),
        applied: true,
        undo,
      };
    }),

  undoMetadataEdit: protectedProcedure
    .input(z.object({ entries: z.array(metadataUndoEntrySchema).min(1).max(500) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      let restored = 0;
      for (const entry of input.entries) {
        const location =
          entry.location &&
          path.resolve(entry.location).startsWith(`${path.resolve(OBJECTS_DIR)}${path.sep}`)
            ? entry.location
            : null;
        const rows = await db
          .update(musicTracks)
          .set({
            ...entry.core,
            extendedMetadata: normalizeExtendedMetadata(entry.extendedMetadata),
            artworkUrl: entry.artworkUrl,
            ...(location ? { location, sizeBytes: entry.sizeBytes, format: entry.format } : {}),
            fileMetadata: entry.fileMetadata,
          })
          .where(and(eq(musicTracks.id, entry.id), eq(musicTracks.userId, ctx.session.user.id)))
          .returning({ id: musicTracks.id });
        restored += rows.length;
      }
      return { restored };
    }),

  writeTrackTags: hostProcedure
    .input(z.object({ ids: z.array(z.number().int()).min(1).max(500) }))
    .mutation(async ({ ctx, input }) => {
      const tracks = await ownedTracks(ctx.session.user.id, input.ids);
      const undo = tracks.map(metadataUndoEntry);
      const results: Array<{ id: number; ok: boolean; error?: string }> = [];
      for (const track of tracks) {
        try {
          await applyRemux(ctx.session.user.id, track, {});
          results.push({ id: track.id, ok: true });
        } catch (error) {
          results.push({
            id: track.id,
            ok: false,
            error: error instanceof Error ? error.message : 'Write failed',
          });
        }
      }
      return { results, undo };
    }),

  setTrackArtwork: hostProcedure
    .input(
      z.object({
        ids: z.array(z.number().int()).min(1).max(500),
        source: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('url'), url: z.string().url().max(2000) }),
          z.object({ kind: z.literal('upload'), base64: z.string().max(24 * 1024 * 1024) }),
          z.object({ kind: z.literal('coverArtArchive') }),
          z.object({ kind: z.literal('remove') }),
        ]),
        embed: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const tracks = await ownedTracks(ctx.session.user.id, input.ids);
      const undo = tracks.map(metadataUndoEntry);
      const db = requireDb();
      let sharedBytes: Uint8Array | null = null;
      if (input.source.kind === 'url') {
        const fetched = await fetchUpstream(input.source.url, {
          maxBytes: MAX_ARTWORK_BYTES,
          timeoutMs: 30_000,
        });
        if (fetched.status < 200 || fetched.status >= 300) {
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: `Artwork URL answered ${fetched.status}`,
          });
        }
        sharedBytes = fetched.body;
      } else if (input.source.kind === 'upload') {
        sharedBytes = new Uint8Array(Buffer.from(input.source.base64, 'base64'));
      }
      const results: Array<{ id: number; ok: boolean; error?: string }> = [];
      for (const track of tracks) {
        try {
          const extended = normalizeExtendedMetadata(track.extendedMetadata);
          if (input.source.kind === 'remove') {
            await db
              .update(musicTracks)
              .set({
                artworkUrl: null,
                extendedMetadata: normalizeExtendedMetadata({
                  ...extended,
                  artworkSource: '',
                  artworkObject: '',
                }),
              })
              .where(eq(musicTracks.id, track.id));
            if (input.embed && serverFile(track)) {
              await applyRemux(
                ctx.session.user.id,
                track,
                { removeArtwork: true },
                {
                  artworkSource: '',
                  artworkObject: '',
                },
              );
            }
            results.push({ id: track.id, ok: true });
            continue;
          }
          let bytes = sharedBytes;
          let sourceLabel = input.source.kind === 'url' ? 'url' : 'upload';
          if (input.source.kind === 'coverArtArchive') {
            if (!extended.musicBrainzReleaseId) {
              throw new Error('Track has no MusicBrainz release id; auto-tag first');
            }
            const fetched = await fetchUpstream(
              `https://coverartarchive.org/release/${extended.musicBrainzReleaseId}/front-1200`,
              { maxBytes: MAX_ARTWORK_BYTES, timeoutMs: 30_000 },
            );
            if (fetched.status < 200 || fetched.status >= 300) {
              throw new Error(`Cover Art Archive answered ${fetched.status}`);
            }
            bytes = fetched.body;
            sourceLabel = 'cover-art-archive';
          }
          if (!bytes) throw new Error('No artwork bytes');
          const stored = await storeArtworkBytes(bytes);
          await db
            .update(musicTracks)
            .set({
              artworkUrl: `/api/music/artwork/${track.id}`,
              extendedMetadata: normalizeExtendedMetadata({
                ...extended,
                artworkSource: sourceLabel,
                artworkObject: stored.object,
              }),
            })
            .where(eq(musicTracks.id, track.id));
          if (input.embed && serverFile(track)) {
            const [fresh] = await ownedTracks(ctx.session.user.id, [track.id]);
            if (fresh) {
              await applyRemux(
                ctx.session.user.id,
                fresh,
                { artworkObject: stored.object },
                { artworkSource: 'embedded', artworkObject: stored.object },
              );
            }
          }
          results.push({ id: track.id, ok: true });
        } catch (error) {
          results.push({
            id: track.id,
            ok: false,
            error: error instanceof Error ? error.message : 'Artwork failed',
          });
        }
      }
      return { results, undo };
    }),

  autoTagCandidates: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const [track] = await ownedTracks(ctx.session.user.id, [input.id]);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      const cleanQuery = (value: string) => value.replace(/["\\]/g, ' ').trim();
      const query = track.isrc
        ? `isrc:${cleanQuery(track.isrc)}`
        : `recording:"${cleanQuery(track.title)}" AND artist:"${cleanQuery(track.artist)}"${
            track.album ? ` AND release:"${cleanQuery(track.album)}"` : ''
          }`;
      const json = await musicBrainzJson(
        `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(query)}&fmt=json&limit=10`,
      );
      return {
        candidates: parseMusicBrainzRecordingSearch(json, {
          title: track.title,
          artist: track.artist,
          album: track.album,
          isrc: track.isrc ?? '',
        }),
        attribution: 'MusicBrainz (CC0) + Cover Art Archive',
      };
    }),

  applyAutoTag: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        recordingId: z.string().uuid(),
        fields: z
          .array(
            z.enum([
              'title',
              'artist',
              'album',
              'year',
              'isrc',
              'barcode',
              'catalogueNumber',
              'label',
              'musicBrainzIds',
            ]),
          )
          .min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [track] = await ownedTracks(ctx.session.user.id, [input.id]);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      const json = await musicBrainzJson(
        `https://musicbrainz.org/ws/2/recording/${input.recordingId}?inc=artist-credits+releases+isrcs+labels&fmt=json`,
      );
      const [candidate] = parseMusicBrainzRecordingSearch(
        { recordings: [json] },
        { title: track.title, artist: track.artist, album: track.album, isrc: track.isrc ?? '' },
      );
      if (!candidate) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Recording not found' });
      }
      const undo = [metadataUndoEntry(track)];
      const corePatch: Record<string, unknown> = {};
      const extendedPatch: Record<string, unknown> = {};
      for (const field of input.fields) {
        if (field === 'title' && candidate.title) corePatch.title = candidate.title;
        if (field === 'artist' && candidate.artist) {
          corePatch.artist = candidate.artist;
          extendedPatch.artists = [candidate.artist];
        }
        if (field === 'album' && candidate.album) corePatch.album = candidate.album;
        if (field === 'year' && candidate.year) corePatch.year = candidate.year;
        if (field === 'isrc' && candidate.isrcs[0]) corePatch.isrc = candidate.isrcs[0];
        if (field === 'barcode' && candidate.barcode) extendedPatch.barcode = candidate.barcode;
        if (field === 'catalogueNumber' && candidate.catalogueNumber)
          extendedPatch.catalogueNumber = candidate.catalogueNumber;
        if (field === 'label' && candidate.label) extendedPatch.label = candidate.label;
        if (field === 'musicBrainzIds') {
          extendedPatch.musicBrainzRecordingId = candidate.recordingId;
          extendedPatch.musicBrainzReleaseId = candidate.releaseId;
          extendedPatch.musicBrainzArtistId = candidate.artistId;
        }
      }
      const db = requireDb();
      const [row] = await db
        .update(musicTracks)
        .set({
          ...corePatch,
          extendedMetadata: normalizeExtendedMetadata({
            ...normalizeExtendedMetadata(track.extendedMetadata),
            ...extendedPatch,
          }),
        })
        .where(and(eq(musicTracks.id, track.id), eq(musicTracks.userId, ctx.session.user.id)))
        .returning();
      return { track: row, candidate, undo };
    }),

  genreTree: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const tracks = await db
      .select({ id: musicTracks.id, genre: musicTracks.genre })
      .from(musicTracks)
      .where(eq(musicTracks.userId, ctx.session.user.id));
    return { tree: genreTree(tracks), total: tracks.length };
  }),

  renameGenre: protectedProcedure
    .input(
      z.object({
        from: z.string().min(1).max(200),
        to: z.string().min(1).max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const tracks = await db
        .select()
        .from(musicTracks)
        .where(eq(musicTracks.userId, ctx.session.user.id));
      const fromKey = normalizeGenre(input.from).canonical.toLowerCase();
      const affected = tracks.filter(
        (track) => normalizeGenre(track.genre).canonical.toLowerCase() === fromKey,
      );
      const undo = affected.map(metadataUndoEntry);
      const target = input.to.trim();
      for (const track of affected) {
        await db
          .update(musicTracks)
          .set({
            genre: target,
            extendedMetadata: normalizeExtendedMetadata({
              ...normalizeExtendedMetadata(track.extendedMetadata),
              genrePath: normalizeGenre(target).path,
            }),
          })
          .where(eq(musicTracks.id, track.id));
      }
      return { renamed: affected.length, undo };
    }),

  filenamePattern: protectedProcedure
    .input(
      z.object({
        pattern: z.string().min(1).max(500),
        filename: z.string().max(500).optional(),
        id: z.number().int().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      let preview = '';
      if (input.id) {
        const [track] = await ownedTracks(ctx.session.user.id, [input.id]);
        if (track) {
          preview = filenameFromMetadata(input.pattern, {
            artist: track.artist,
            albumArtist: track.albumArtist,
            album: track.album,
            title: track.title,
            composer: track.composer,
            genre: track.genre,
            year: track.year,
            trackNo: track.trackNo,
            discNo: track.discNo,
          });
        }
      }
      return {
        preview,
        parsed: input.filename ? metadataFromFilenamePattern(input.pattern, input.filename) : null,
      };
    }),
};
