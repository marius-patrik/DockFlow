import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { remoteGit } from './remote-git';

export async function remoteGitLog(host: HostInfo, args: string[]) {
  const out = await remoteGit(host, [
    'log',
    ...args,
    '--format=%H%x00%P%x00%an%x00%aI%x00%s%x1e',
  ]).catch((error: unknown) => {
    ignoreCaughtError(
      'remote git log in remote git',
      error,
      'optional remote data; the fallback renders without it',
    );
    return '';
  });
  return out
    .split('\x1e')
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => {
      const [hash, parents, author, date, ...msg] = r.split('\0');
      return {
        hash: hash!,
        shortHash: hash!.slice(0, 7),
        parents: parents ? parents.split(' ').filter(Boolean) : [],
        author: author!,
        date: date!,
        message: msg.join('\0'),
      };
    });
}
