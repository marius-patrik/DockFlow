import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec } from '../hosts/remote-exec';
import { remoteGuard } from '../hosts/remote-guard';
import { remotePathExpr } from '../hosts/remote-path-expr';
import { shellQuote } from '../hosts/shell-quote';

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
