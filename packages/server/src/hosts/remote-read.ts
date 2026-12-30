import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { decodeFileBuffer } from '../decode-file-buffer';
import { detectFileEncoding } from '../detect-file-encoding';
import type { FileEncoding } from '../file-encoding';
import { remoteExec } from './remote-exec';
import { MAX_READ } from './remote-files';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteRead(host: HostInfo, inputPath: string, requested?: FileEncoding) {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Is a directory: .' });
  const file = remotePathExpr(host, rel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -f ${file} ] || { echo "Not found: ${rel}" >&2; exit 1; }; ` +
      `s=$(stat -c %s -- ${file} 2>/dev/null || stat -f %z ${file}); ` +
      `[ "$s" -gt ${MAX_READ} ] && { echo "File is larger than 1 MB: ${rel}" >&2; exit 1; }; ` +
      `base64 < ${file}`,
  );
  const buffer = Buffer.from(out.replaceAll(/\s/g, ''), 'base64');
  const encoding = requested ?? detectFileEncoding(buffer);
  const content = decodeFileBuffer(buffer, encoding);
  if (content.slice(0, 8192).includes('\0'))
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Binary file: ${rel}` });
  return { path: rel, content, encoding };
}
