import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteExec } from './remote-exec';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteDelete(host: HostInfo, inputPath: string) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot delete the root' });
  await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -e ${remotePathExpr(host, rel)} ] || { echo "Not found: ${rel}" >&2; exit 1; }; rm -rf ${remotePathExpr(host, rel)}`,
  );
  return { path: rel };
}
