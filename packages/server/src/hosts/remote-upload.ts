import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteWriteBytes } from './remote-files-remote-write-bytes';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteUpload(
  host: HostInfo,
  inputPath: string,
  base64: string,
  bytes: number,
) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot upload to the root' });
  await remoteWriteBytes(host, rel, base64, true);
  return { path: rel, bytes };
}
