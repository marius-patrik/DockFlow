import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isEnvFile } from '../workspace-path';
import { remoteExec, remotePathExpr } from './remote-workspace';
import { shellQuote } from './ssh-args';

/** Git on the selected SSH host (slice 2): raw git, same shapes as local. */
export async function remoteGit(
  host: HostInfo,
  args: string[],
  options: { stdin?: string } = {},
): Promise<string> {
  const root = remotePathExpr(host, '');
  return remoteExec(
    host,
    `GIT_TERMINAL_PROMPT=0 git -C ${root} ${args.map(shellQuote).join(' ')}`,
    options,
  );
}

const NO_REPO = /not a git repository/i;

export async function remoteGitStatus(host: HostInfo) {
  const out = await remoteGit(host, ['status', '--porcelain=v2', '--branch']).catch(
    (error: unknown) => {
      // Plain folder on the host: expected empty state, not a 400.
      if (NO_REPO.test(error instanceof Error ? error.message : '')) return null;
      throw error;
    },
  );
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
      if (!isEnvFile(p)) untracked.push(p);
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

export async function remoteGitBranches(host: HostInfo) {
  const out = await remoteGit(host, [
    'branch',
    '-a',
    '--format=%(refname)%00%(HEAD)%00%(refname:short)',
  ]).catch((error: unknown) => {
    if (NO_REPO.test(error instanceof Error ? error.message : '')) return null;
    throw error;
  });
  if (out === null) return { isRepo: false, current: '', branches: [] };
  let current = '';
  const branches = out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [ref, head, short] = line.split('\0');
      const remote = ref!.startsWith('refs/remotes/');
      const name = short ?? '';
      const isCurrent = head === '*';
      if (isCurrent) current = name;
      return { name, current: isCurrent, remote };
    })
    .filter((b) => !b.name.includes(' -> '));
  return { isRepo: true, current, branches };
}
