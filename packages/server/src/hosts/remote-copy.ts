import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteExec } from './remote-exec';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteCopy(host: HostInfo, fromInput: string, toInput: string) {
  const from = validateRemoteRel(fromInput);
  const to = validateRemoteRel(toInput);
  if (!from || !to) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot copy the root' });
  await remoteExec(
    host,
    `${remoteGuard(host, from)}; [ -e ${remotePathExpr(host, from)} ] || { echo "Not found: ${from}" >&2; exit 1; }; ` +
      `[ -e ${remotePathExpr(host, to)} ] && { echo "Already exists: ${to}" >&2; exit 1; }; ` +
      `mkdir -p "$(dirname ${remotePathExpr(host, to)})" && cp -R ${remotePathExpr(host, from)} ${remotePathExpr(host, to)} && ` +
      `find ${remotePathExpr(host, to)} \\( -name '.env' -o -name '.env.*' ! -name '.env.example' -o -name '.git' -o -name '.postgres-data' \\) -exec rm -rf {} + 2>/dev/null; true`,
  );
  return { path: to };
}
