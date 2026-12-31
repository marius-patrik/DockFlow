import type { HostInfo } from '@dockflow/client/lib/host-types';
import { NO_REPO, remoteGit } from './remote-git';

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
