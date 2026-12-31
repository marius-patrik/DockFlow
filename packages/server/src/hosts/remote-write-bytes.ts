import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { spawnHost } from './remote-source-spawn-host';
import { validateRemoteRel } from './validate-remote-rel';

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
