import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { classifySourceHealth } from '@dockflow/client/lib/classify-source-health';
import { isPlaylistFileName } from '@dockflow/client/lib/is-playlist-file-name';
import { isVideoFileName } from '@dockflow/client/lib/is-video-file-name';
import { parsePlaylistText } from '@dockflow/client/lib/parse-playlist-text';
import { srtToVtt } from '@dockflow/client/lib/srt-to-vtt';
import type { QueueItem } from '@dockflow/client/lib/video-open';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { hostProcedure } from './procedure';
import { resolveWorkspacePath } from './resolve-workspace-path';

/** Video slice 8 (parity §1 Open/Sources): workspace file/folder
 * picker data, multi-target + folder + playlist resolution into a
 * queue, and honest source-health inspection (zero-byte / corrupt /
 * encrypted / no-streams) before playback. Auto-MCP via video.*. */

const MAX_QUEUE = 500;
const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;

function titleOf(target: string): string {
  return path.basename(target) || target;
}

async function walkVideos(absDir: string, depth: number, out: QueueItem[]): Promise<void> {
  if (depth > 8 || out.length >= MAX_QUEUE) return;
  const entries = await readdir(absDir, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'walk videos in video open',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  });
  const root = resolveWorkspacePath('.').abs;
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(absDir, entry.name);
    if (entry.isDirectory()) await walkVideos(full, depth + 1, out);
    else if (isVideoFileName(entry.name) && !isPlaylistFileName(entry.name)) {
      const rel = path.relative(root, full).split(path.sep).join('/');
      out.push({ target: rel, kind: 'file', title: entry.name });
    }
    if (out.length >= MAX_QUEUE) return;
  }
}

export async function resolveOpenTarget(target: string): Promise<QueueItem[]> {
  const trimmed = target.trim();
  if (/^(https?|rtsp|rtsps|rtmp|rtmps|srt|udp|rtp|ftp|ftps):\/\//i.test(trimmed))
    return [{ target: trimmed, kind: 'url', title: titleOf(trimmed) }];
  const { abs, rel } = resolveWorkspacePath(trimmed);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch((error: unknown) => {
    ignoreCaughtError(
      'resolve open target in video open',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (!info)
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: `Not found: ${trimmed} — it may have been moved or deleted. Relink by opening its new location; the rest of the queue is unaffected.`,
    });
  if (info.isDirectory()) {
    const items: QueueItem[] = [];
    await walkVideos(abs, 0, items);
    if (items.length === 0)
      throw new TRPCError({ code: 'BAD_REQUEST', message: `No video files under ${trimmed}.` });
    return items;
  }
  if (isPlaylistFileName(trimmed)) {
    if (info.size > MAX_PLAYLIST_BYTES)
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Playlist file is too large.' });
    const text = await readFile(abs, 'utf8');
    const baseDir = path.posix.dirname(rel);
    const items: QueueItem[] = [];
    for (const entry of parsePlaylistText(trimmed, text)) {
      if (/^(https?|rtsp|rtmp|srt|udp|rtp):\/\//i.test(entry.target)) {
        items.push({
          target: entry.target,
          kind: 'url',
          title: entry.title ?? titleOf(entry.target),
        });
      } else {
        const clean = entry.target.replace(/^file:\/\//i, '');
        const resolved = path.posix.normalize(
          path.posix.isAbsolute(clean) ? clean.slice(1) : path.posix.join(baseDir, clean),
        );
        items.push({ target: resolved, kind: 'file', title: entry.title ?? titleOf(resolved) });
      }
      if (items.length >= MAX_QUEUE) break;
    }
    if (items.length === 0)
      throw new TRPCError({ code: 'BAD_REQUEST', message: `No entries in playlist ${trimmed}.` });
    return items;
  }
  return [{ target: rel, kind: 'file', title: titleOf(rel) }];
}

export const videoOpenProcedures = {
  /** Folder listing for the open dialog: subfolders + video/playlist
   * files (media filter) or every file (all-files filter). */
  browseOpenable: hostProcedure
    .input(
      z.object({
        folder: z.string().max(1024).default('.'),
        allFiles: z.boolean().default(false),
      }),
    )
    .query(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.folder || '.');
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const entries = await readdir(abs, { withFileTypes: true }).catch(() => {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Folder not found: ${input.folder}` });
      });
      const folders: Array<{ name: string; path: string }> = [];
      const files: Array<{ name: string; path: string; sizeBytes: number; playlist: boolean }> = [];
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.name.startsWith('.')) continue;
        const childRel = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) folders.push({ name: entry.name, path: childRel });
        else if (input.allFiles || isVideoFileName(entry.name) || isPlaylistFileName(entry.name)) {
          const info = await stat(path.join(abs, entry.name)).catch((error: unknown) => {
            ignoreCaughtError(
              'browse openable in video open',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return null;
          });
          files.push({
            name: entry.name,
            path: childRel,
            sizeBytes: info?.size ?? 0,
            playlist: isPlaylistFileName(entry.name),
          });
        }
      }
      return {
        folder: rel,
        parent: rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : rel ? '' : null,
        folders,
        files,
      };
    }),

  /** Resolve files/folders/playlists/URLs into one ordered queue.
   * Per-target failures are reported, never fatal to the rest. */
  resolveOpenTargets: hostProcedure
    .input(z.object({ targets: z.array(z.string().min(1).max(2048)).min(1).max(100) }))
    .mutation(async ({ input }) => {
      const queue: QueueItem[] = [];
      const errors: Array<{ target: string; message: string }> = [];
      for (const target of input.targets) {
        try {
          queue.push(...(await resolveOpenTarget(target)));
        } catch (cause) {
          errors.push({
            target,
            message: cause instanceof Error ? cause.message : String(cause),
          });
        }
        if (queue.length >= MAX_QUEUE) break;
      }
      return { queue: queue.slice(0, MAX_QUEUE), errors };
    }),

  /** Source health before opening: zero-byte, corrupt/non-media,
   * encrypted container, no streams — with probe detail. */
  inspectSource: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch((error: unknown) => {
        ignoreCaughtError(
          'inspect source in video open',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (!info?.isFile())
        return {
          path: rel,
          sizeBytes: 0,
          state: 'missing' as const,
          message: `Not found: ${input.path} — it may have been moved or deleted.`,
          container: null,
          durationSec: null,
          streams: [],
        };
      const head = await readFile(abs).then(
        (buffer) => buffer.subarray(0, 4096),
        () => Buffer.alloc(0),
      );
      const encrypted =
        head.includes(Buffer.from('encv')) ||
        head.includes(Buffer.from('sinf')) ||
        /encrypted|password/i.test(head.toString('latin1'));
      let probeOk = false;
      let container: string | null = null;
      let durationSec: number | null = null;
      let streams: Array<{ index: number; kind: string; codec: string }> = [];
      if (info.size > 0) {
        const { probeFile } = await import('./video');
        const probed = await probeFile(abs).catch((error: unknown) => {
          ignoreCaughtError(
            'inspect source in video open',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return null;
        });
        if (probed) {
          probeOk = true;
          container = probed.container;
          durationSec = probed.durationSec;
          streams = probed.streams.map((s) => ({ index: s.index, kind: s.kind, codec: s.codec }));
        }
      }
      const health = classifySourceHealth({
        sizeBytes: info.size,
        probeOk,
        streamCount: streams.filter((s) => s.kind === 'video' || s.kind === 'audio').length,
        encrypted: encrypted && !probeOk,
      });
      return {
        path: rel,
        sizeBytes: info.size,
        state: health.state,
        message: health.message,
        container,
        durationSec,
        streams,
      };
    }),

  /** External subtitle file (SRT/VTT) as WebVTT text for a <track>. */
  externalSubtitle: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch((error: unknown) => {
        ignoreCaughtError(
          'external subtitle in video open',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (!info?.isFile())
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Subtitle file not found: ${input.path}`,
        });
      if (info.size > 5 * 1024 * 1024)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Subtitle file is too large.' });
      if (!/\.(srt|vtt)$/i.test(rel))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'External subtitles must be .srt or .vtt.',
        });
      return { path: rel, vtt: srtToVtt(await readFile(abs, 'utf8')) };
    }),
};
