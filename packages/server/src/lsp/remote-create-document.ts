import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec, remoteGuard, remotePathExpr } from '../hosts/remote-workspace';

export async function remoteCreateDocument(
  host: HostInfo,
  relPath: string,
  overwrite: boolean,
  ignoreIfExists: boolean,
): Promise<'created' | 'exists'> {
  const file = remotePathExpr(host, relPath);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, relPath)}; if [ -e ${file} ]; then echo exists; ` +
      `${overwrite ? `: > ${file}; echo created;` : ''} ` +
      `else mkdir -p "$(dirname ${file})" && : > ${file} && echo created; fi`,
  );
  if (out.includes('created')) return 'created';
  if (ignoreIfExists) return 'exists';
  return 'exists';
}
