import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec, remoteGuard, remotePathExpr } from '../hosts/remote-workspace';
import { shellQuote } from '../hosts/ssh-args';

export async function remoteDeleteDocument(
  host: HostInfo,
  relPath: string,
  recursive: boolean,
  ignoreIfNotExists: boolean,
): Promise<void> {
  const file = remotePathExpr(host, relPath);
  await remoteExec(
    host,
    `${remoteGuard(host, relPath)}; ` +
      `[ -e ${file} ] || { ${ignoreIfNotExists ? 'exit 0' : `echo ${shellQuote(`Not found: ${relPath}`)} >&2; exit 1`}; }; ` +
      `rm ${recursive ? '-rf' : '-f'} ${file}`,
  );
}
