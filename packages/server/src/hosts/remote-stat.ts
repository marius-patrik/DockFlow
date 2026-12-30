import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { remoteExec } from './remote-exec';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import type { RemoteStat } from './remote-source';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteStat(host: HostInfo, inputPath: string): Promise<RemoteStat> {
  const rel = validateRemoteRel(inputPath);
  if (!rel) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Is a directory: .' });
  const file = remotePathExpr(host, rel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, rel)}; [ -e ${file} ] || { echo "Not found: ${rel}" >&2; exit 1; }; ` +
      `if [ -d ${file} ]; then echo directory; else echo file; fi; ` +
      `stat -c %s -- ${file} 2>/dev/null || stat -f %z ${file}; ` +
      `stat -c %Y -- ${file} 2>/dev/null || stat -f %m ${file}`,
  );
  const [kind, size, mtime] = out.trim().split('\n');
  return {
    rel,
    size: Number(size) || 0,
    mtimeMs: (Number(mtime) || 0) * 1000,
    isDirectory: kind === 'directory',
  };
}
