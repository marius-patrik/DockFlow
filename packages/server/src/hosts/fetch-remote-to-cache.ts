import { createHash } from 'node:crypto';
import { mkdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { spawnHost } from './remote-source-spawn-host';
import { remoteStat } from './remote-stat';

/**
 * Materialise a remote file into the local cache (seekable copy for
 * ffmpeg/Range/SQLite). Keyed by host, path, size and mtime, so an
 * unchanged remote file is fetched once.
 */
export async function fetchRemoteToCache(
  host: HostInfo,
  inputPath: string,
  options: { cacheDir: string; maxBytes: number },
): Promise<{ abs: string; rel: string; size: number; mtimeMs: number }> {
  const info = await remoteStat(host, inputPath);
  if (info.isDirectory)
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${info.rel}` });
  if (info.size > options.maxBytes)
    throw new TRPCError({
      code: 'PAYLOAD_TOO_LARGE',
      message: `File larger than ${Math.round(options.maxBytes / 1024 / 1024)} MB: ${info.rel}`,
    });
  const key = createHash('sha256')
    .update(`${host.id}:${host.hostname ?? ''}:${info.rel}:${info.size}:${info.mtimeMs}`)
    .digest('hex')
    .slice(0, 32);
  const ext = path.posix.extname(info.rel).toLowerCase();
  const abs = path.join(options.cacheDir, `${key}${ext}`);
  const existing = await stat(abs).catch((error: unknown) => {
    ignoreCaughtError(
      'fetch remote to cache in remote source',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (existing?.size === info.size) return { abs, ...info };
  await mkdir(options.cacheDir, { recursive: true });
  const tmp = `${abs}.tmp-${process.pid}`;
  const file = remotePathExpr(host, info.rel);
  const proc = spawnHost(host, `${remoteGuard(host, info.rel)}; cat ${file}`, false);
  const sink = Bun.file(tmp).writer();
  let written = 0;
  const reader = proc.stdout.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    written += value.length;
    if (written > options.maxBytes) {
      proc.kill();
      await Promise.resolve(sink.end()).catch((error: unknown) => {
        ignoreCaughtError(
          'existing in remote source',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
      throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: `File too large: ${info.rel}` });
    }
    sink.write(value);
  }
  await sink.end();
  const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0 || written !== info.size) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: stderr.trim().slice(0, 500) || `Remote copy incomplete: ${info.rel}`,
    });
  }
  await rename(tmp, abs);
  return { abs, ...info };
}
