import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec } from '../hosts/remote-exec';
import { remoteGuard } from '../hosts/remote-guard';
import { remotePathExpr } from '../hosts/remote-path-expr';

export async function remoteRenameDocument(
  host: HostInfo,
  fromRel: string,
  toRel: string,
  overwrite: boolean,
  ignoreIfExists: boolean,
): Promise<'renamed' | 'exists'> {
  const from = remotePathExpr(host, fromRel);
  const to = remotePathExpr(host, toRel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, fromRel)}; ${remoteGuard(host, toRel)}; ` +
      `if [ -e ${to} ] && [ ${overwrite ? '1' : '0'} = 0 ]; then echo exists; ` +
      `else mkdir -p "$(dirname ${to})" && mv -f ${from} ${to} && echo renamed; fi`,
  );
  if (out.includes('renamed')) return 'renamed';
  void ignoreIfExists;
  return 'exists';
}
