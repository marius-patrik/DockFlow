import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteExec } from './remote-exec';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteRename(host: HostInfo, fromInput: string, toInput: string) {
  const from = validateRemoteRel(fromInput);
  const to = validateRemoteRel(toInput);
  if (!from || !to) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot rename the root' });
  await remoteExec(
    host,
    `${remoteGuard(host, from)}; [ -e ${remotePathExpr(host, from)} ] || { echo "Not found: ${from}" >&2; exit 1; }; ` +
      `[ -e ${remotePathExpr(host, to)} ] && { echo "Already exists: ${to}" >&2; exit 1; }; ` +
      `mkdir -p "$(dirname ${remotePathExpr(host, to)})" && mv ${remotePathExpr(host, from)} ${remotePathExpr(host, to)}`,
  );
  return { path: to };
}
