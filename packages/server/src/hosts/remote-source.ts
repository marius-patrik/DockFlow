import { createHash } from 'node:crypto';
import { mkdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { remoteExec, remoteGuard, remotePathExpr, validateRemoteRel } from './remote-workspace';
import { sshArgs } from './ssh-args';
import { sshSpawnEnv } from './user-ssh-dir';

/**
 * Binary file sources on the selected SSH host (slice 4): Document,
 * Music and Video read/write files that live on the remote, under the
 * same root-relative paths and .env/internal/symlink guards as
 * Explorer (remote-workspace). Bytes stream over system OpenSSH
 * (`cat`), never through the 4 MB-capped text transport. Large media
 * is materialised once into a local cache keyed by host+path+size+
 * mtime so ffmpeg/ffprobe and Range serving keep seekable local files;
 * a changed remote file re-fetches under a new key.
 */

export interface RemoteStat {
  rel: string;
  size: number;
  mtimeMs: number;
  isDirectory: boolean;
}

function spawnHost(host: HostInfo, command: string, stdin: boolean) {
  const argv = host.kind === 'local' ? ['sh', '-lc', command] : ['ssh', ...sshArgs(host), command];
  return Bun.spawn(argv, {
    ...(host.kind === 'ssh' && host.ownerId ? { env: sshSpawnEnv(host.ownerId) } : {}),
    stdin: stdin ? 'pipe' : 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
}

export async function remoteStat(host: HostInfo, inputPath: string): Promise<RemoteStat> {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Is a directory: .' });
  const file = remotePathExpr(host, rel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -e ${file} ] || { echo "Not found: ${rel}" >&2; exit 1; }; ` +
      `if [ -d ${file} ]; then echo directory; else echo file; fi; ` +
      `stat -c %s -- ${file} 2>/dev/null || stat -f %z ${file}; ` +
      `stat -c %Y -- ${file} 2>/dev/null || stat -f %m ${file}`,
  );
  const [kind, size, mtime] = out.trim().split('\n');
  return {
    rel,
    size: Number(size) || 0,
    mtimeMs: (Number(mtime) || 0) * 1000,
    isDirectory: kind === 'directory',
  };
}

export async function remoteExists(host: HostInfo, inputPath: string): Promise<boolean> {
  try {
    await remoteStat(host, inputPath);
    return true;
  } catch (error) {
    ignoreCaughtError(
      'remote exists in remote source',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return false;
  }
}

/** Read a remote file fully into memory (caller caps size first). */
export async function remoteReadBytes(
  host: HostInfo,
  inputPath: string,
  maxBytes: number,
): Promise<{ rel: string; bytes: Buffer }> {
  const info = await remoteStat(host, inputPath);
  if (info.isDirectory)
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${info.rel}` });
  if (info.size > maxBytes)
    throw new TRPCError({
      code: 'PAYLOAD_TOO_LARGE',
      message: `File larger than ${Math.round(maxBytes / 1024 / 1024)} MB: ${info.rel}`,
    });
  const file = remotePathExpr(host, info.rel);
  const proc = spawnHost(host, `${remoteGuard(host, info.rel)}; cat ${file}`, false);
  const [buffer, stderr, code] = await Promise.all([
    new Response(proc.stdout).arrayBuffer(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0)
    throw new TRPCError({ code: 'BAD_REQUEST', message: stderr.trim().slice(0, 500) });
  return { rel: info.rel, bytes: Buffer.from(buffer) };
}

export async function remoteWriteBytes(
  host: HostInfo,
  inputPath: string,
  bytes: Buffer,
  exclusive = false,
): Promise<{ rel: string; bytes: number }> {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot write the root' });
  const file = remotePathExpr(host, rel);
  const proc = spawnHost(
    host,
    `${remoteGuard(host, rel)}; mkdir -p "$(dirname ${file})" || exit 1; ` +
      (exclusive ? `[ -e ${file} ] && { echo "Already exists: ${rel}" >&2; exit 1; }; ` : '') +
      `cat > ${file}`,
    true,
  );
  proc.stdin?.write(bytes);
  await proc.stdin?.end();
  const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0)
    throw new TRPCError({
      code: /already exists/i.test(stderr) ? 'CONFLICT' : 'BAD_REQUEST',
      message: stderr.trim().slice(0, 500) || `exit ${code}`,
    });
  return { rel, bytes: bytes.length };
}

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
