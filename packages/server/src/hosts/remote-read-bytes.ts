import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { spawnHost } from './remote-source-spawn-host';
import { remoteStat } from './remote-stat';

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
