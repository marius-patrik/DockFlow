import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { LocalRepo } from '../active-repo';
import { remoteExec } from './remote-exec';
import { remotePathExpr } from './remote-path-expr';

export async function listRemoteRepos(host: HostInfo): Promise<LocalRepo[]> {
  const root = remotePathExpr(host, '');
  const out = await remoteExec(
    host,
    `cd ${root} || exit 1; ` +
      `for d in */; do [ -d "$d" ] || continue; n=\${d%/}; case "$n" in .*) continue;; esac; ` +
      `g=0; [ -e "$n/.git" ] && g=1; printf 'w\\t%s\\t%s\\n' "$g" "$n"; done; ` +
      `if [ -d .dockflow/repos ]; then cd .dockflow/repos; for o in */; do [ -d "$o" ] || continue; ` +
      `for r in "$o"*/; do [ -d "$r" ] || continue; printf 'c\\t1\\t%s\\n' "\${r%/}"; done; done; fi`,
  ).catch((error: unknown) => {
    ignoreCaughtError(
      'list remote repos in remote repos',
      error,
      'optional remote data; the fallback renders without it',
    );
    return '';
  });
  const repos: LocalRepo[] = [
    {
      id: 'remote:.',
      label: host.defaultPath?.trim() || 'Home',
      kind: 'workspace',
      isGit: false,
      fullName: null,
    },
  ];
  for (const line of out.split('\n').filter(Boolean)) {
    const [kind, git, ...rest] = line.split('\t');
    const name = rest.join('\t');
    if (kind === 'w') {
      repos.push({
        id: `remote:${name}`,
        label: name,
        kind: 'workspace',
        isGit: git === '1',
        fullName: null,
      });
    } else if (kind === 'c') {
      repos.push({
        id: `remote-clone:${name}`,
        label: name.split('/')[1] ?? name,
        kind: 'clone',
        isGit: true,
        fullName: name,
      });
    }
  }
  return repos;
}
