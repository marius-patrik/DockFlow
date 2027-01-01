import type { HostInfo } from '@dockflow/client/lib/host-types';
import { isEnvFile } from '../is-env-file';
import { NO_REPO, remoteGit } from './remote-git';

export async function remoteGitStatus(host: HostInfo) {
  const out = await remoteGit(host, [
    'status',
    '--porcelain=v2',
    '--branch',
    '--untracked-files=all',
  ]).catch((error: unknown) => {
    // Plain folder on the host: expected empty state, not a 400.
    if (NO_REPO.test(error instanceof Error ? error.message : '')) return null;
    throw error;
  });
  if (out === null) {
    return {
      isRepo: false,
      branch: '',
      upstream: null,
      ahead: 0,
      behind: 0,
      staged: [],
      unstaged: [],
      untracked: [],
    };
  }
  let branch = 'HEAD';
  let upstream: string | null = null;
  let ahead = 0;
  let behind = 0;
  const staged: Array<{ path: string; status: string }> = [];
  const unstaged: Array<{ path: string; status: string }> = [];
  const untracked: string[] = [];
  for (const line of out.split('\n')) {
    if (line.startsWith('# branch.head ')) branch = line.slice(14).trim();
    else if (line.startsWith('# branch.upstream ')) upstream = line.slice(18).trim();
    else if (line.startsWith('# branch.ab ')) {
      const m = /\+(\d+) -(\d+)/.exec(line);
      if (m) {
        ahead = Number(m[1]);
        behind = Number(m[2]);
      }
    } else if (line.startsWith('? ')) {
      const p = line.slice(2);
      // Trailing slash = directory entry (nested repo): not a
      // diffable file, same filter as the local status procedure.
      if (!isEnvFile(p) && !p.endsWith('/')) untracked.push(p);
    } else if (line.startsWith('1 ') || line.startsWith('2 ') || line.startsWith('u ')) {
      const parts = line.split(' ');
      const xy = parts[1] ?? '..';
      const p =
        (line.startsWith('2 ')
          ? parts.slice(9).join(' ').split('\t')[0]
          : parts.slice(8).join(' ')) || '';
      if (!p || isEnvFile(p)) continue;
      if (xy[0] !== '.') staged.push({ path: p, status: xy[0] ?? '' });
      if (xy[1] !== '.') unstaged.push({ path: p, status: xy[1] ?? '' });
    }
  }
  return { isRepo: true, branch, upstream, ahead, behind, staged, unstaged, untracked };
}
