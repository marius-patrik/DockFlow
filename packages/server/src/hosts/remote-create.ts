import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteExec } from './remote-exec';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteCreate(host: HostInfo, inputPath: string, type: 'file' | 'directory') {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot create the root' });
  const target = remotePathExpr(host, rel);
  await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -e ${target} ] && { echo "Already exists: ${rel}" >&2; exit 1; }; ` +
      (type === 'directory'
        ? `mkdir -p "$(dirname ${target})" && mkdir ${target}`
        : `mkdir -p "$(dirname ${target})" && : > ${target}`),
  );
  return { path: rel };
}
