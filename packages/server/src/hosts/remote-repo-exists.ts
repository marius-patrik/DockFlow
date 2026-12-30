import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { remoteExec } from './remote-exec';
import { remotePathExpr } from './remote-path-expr';
import { remoteRepoRel } from './remote-repo-rel';

export async function remoteRepoExists(host: HostInfo, id: string): Promise<boolean> {
  const rel = remoteRepoRel(id);
  if (rel === null) return false;
  const out = await remoteExec(
    host,
    `[ -d ${remotePathExpr(host, rel)} ] && echo yes || echo no`,
  ).catch((error: unknown) => {
    ignoreCaughtError(
      'remote repo exists in remote repos',
      error,
      'optional remote data; the fallback renders without it',
    );
    return 'no';
  });
  return out.trim() === 'yes';
}
