import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec } from './remote-exec';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';

export async function remoteWriteBytes(
  host: HostInfo,
  rel: string,
  base64: string,
  exclusive: boolean,
) {
  const file = remotePathExpr(host, rel);
  await remoteExec(
    host,
    `${remoteGuard(host, rel)}; mkdir -p "$(dirname ${file})" || exit 1; ` +
      (exclusive ? `[ -e ${file} ] && { echo "Already exists: ${rel}" >&2; exit 1; }; ` : '') +
      `base64 -d > ${file} 2>/dev/null || base64 -D > ${file}`,
    { stdin: base64 },
  );
}
