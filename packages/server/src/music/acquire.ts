import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { archiveSafety } from '@dockflow/plugin-music/functions/music-acquisition';
import { TRPCError } from '@trpc/server';
import { and, eq, like } from 'drizzle-orm';
import { classifyAcquisitionInput } from '../classify-acquisition-input';
import { musicTracks } from '../db/schema';
import { musicAcquisitions } from '../db/tables/music-acquisitions';
import { fetchUpstream } from '../fetch-upstream';
import { requireDb } from '../require-db';
import { aria2Path } from './aria2-path';
import { findAudioFiles } from './find-audio-files';
import { importAudioFile } from './import-audio-file';
import { MAX_AUDIO_BYTES, STAGING_DIR } from './music-store-constants';
import { runCommand } from './run-command';
import { ytDlpPath } from './yt-dlp-path';

export async function acquire(
  userId: string,
  input: string,
): Promise<{ jobId: number; trackIds: number[] }> {
  const kind = classifyAcquisitionInput(input);
  const db = requireDb();
  const [job] = await db
    .insert(musicAcquisitions)
    .values({ userId, kind, input, status: 'downloading' })
    .returning({ id: musicAcquisitions.id });
  if (!job) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Job creation failed' });
  const staging = path.join(STAGING_DIR, randomUUID());
  await mkdir(staging, { recursive: true });
  try {
    if (kind === 'youtube') {
      const result = await runCommand(
        [
          ytDlpPath(),
          '-f',
          'bestaudio',
          '--no-playlist',
          '--max-filesize',
          '200M',
          '-o',
          path.join(staging, '%(title)s.%(ext)s'),
          input.trim(),
        ],
        10 * 60_000,
      );
      if (result.code !== 0) throw new Error(`yt-dlp failed: ${result.stderr.slice(-300)}`);
    } else if (kind === 'magnet') {
      const result = await runCommand(
        [
          aria2Path(),
          '--seed-time=0',
          '--bt-stop-timeout=600',
          '--max-connection-per-server=8',
          `--dir=${staging}`,
          input.trim(),
        ],
        15 * 60_000,
      );
      if (result.code !== 0) throw new Error(`aria2 failed: ${result.stderr.slice(-300)}`);
    } else {
      const url = new URL(input.trim());
      if (!['http:', 'https:'].includes(url.protocol))
        throw new Error('Only http(s) links, magnets and YouTube links');
      const result = await fetchUpstream(url.href, {
        maxBytes: MAX_AUDIO_BYTES,
        timeoutMs: 120_000,
      });
      if (result.status < 200 || result.status >= 300)
        throw new Error(`Download returned ${result.status}`);
      const name = path.basename(url.pathname) || 'download.mp3';
      await Bun.write(path.join(staging, name), result.body);
    }
    const files = await findAudioFiles(staging);
    if (!files.length) throw new Error('No audio files found in download');
    // Slice 45 safety gate: quarantine staging is checked (traversal,
    // executables, size/file caps) before anything is imported.
    const entries = await Promise.all(
      files.map(async (file) => {
        const info = await stat(file);
        return {
          path: path.relative(staging, file),
          compressedBytes: info.size,
          uncompressedBytes: info.size,
        };
      }),
    );
    const safety = archiveSafety(entries);
    if (!safety.ok) throw new Error(`Unsafe download: ${safety.violations.join('; ')}`);
    const trackIds: number[] = [];
    for (const file of files.slice(0, 100)) {
      // Slice 45 dedupe: identical content hash already in the library
      // is skipped and the existing track is returned (object store is
      // content-addressed by sha256, so location carries the hash).
      const bytes = await Bun.file(file).arrayBuffer();
      const hash = createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
      const [existing] = await db
        .select({ id: musicTracks.id })
        .from(musicTracks)
        .where(and(eq(musicTracks.userId, userId), like(musicTracks.location, `%${hash}%`)))
        .limit(1);
      if (existing) {
        trackIds.push(existing.id);
        continue;
      }
      trackIds.push(
        await importAudioFile(userId, file, {
          title: path.basename(file, path.extname(file)),
          source: kind,
        }),
      );
    }
    await db
      .update(musicAcquisitions)
      .set({ status: 'done', trackId: trackIds[0] ?? null, updatedAt: new Date() })
      .where(eq(musicAcquisitions.id, job.id));
    return { jobId: job.id, trackIds };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(musicAcquisitions)
      .set({ status: 'failed', error: message, updatedAt: new Date() })
      .where(eq(musicAcquisitions.id, job.id));
    throw new TRPCError({ code: 'BAD_REQUEST', message });
  } finally {
    await rm(staging, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'acquire',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}
