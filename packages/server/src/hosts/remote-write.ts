import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { encodeFileContent } from '../encode-file-content';
import type { FileEncoding } from '../file-encoding';
import { remoteWriteBytes } from './remote-files-remote-write-bytes';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteWrite(
  host: HostInfo,
  inputPath: string,
  content: string,
  encoding: FileEncoding = 'utf8',
) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'FORBIDDEN', message: 'Cannot write the root' });
  let bytes: Buffer;
  try {
    bytes = encodeFileContent(content, encoding);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'Encoding failed',
    });
  }
  await remoteWriteBytes(host, rel, bytes.toString('base64'), false);
  return { path: rel, bytes: bytes.length };
}
