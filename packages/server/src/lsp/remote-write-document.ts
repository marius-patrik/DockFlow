import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec, remoteGuard, remotePathExpr } from '../hosts/remote-workspace';

export async function remoteWriteDocument(
  host: HostInfo,
  relPath: string,
  text: string,
): Promise<void> {
  const file = remotePathExpr(host, relPath);
  await remoteExec(
    host,
    `${remoteGuard(host, relPath)}; mkdir -p "$(dirname ${file})" && ` +
      `{ base64 -d > ${file} 2>/dev/null || base64 -D > ${file}; }`,
    { stdin: Buffer.from(text, 'utf8').toString('base64') },
  );
}
