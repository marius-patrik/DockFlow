import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { LocalRepo } from '../active-repo';
import { remoteExec, remotePathExpr } from './remote-workspace';
import { shellQuote } from './ssh-args';

/**
 * Remote repos (SSH slice 3): workspace folders are the immediate
 * subdirectories of the host root (defaultPath or login home); clones
 * live under `<root>/.dockflow/repos/<owner>/<repo>`. Ids:
 * `remote:<name>`, `remote:.` (the root itself), `remote-clone:<owner>/<repo>`.
 * Selecting one re-roots files/git/watch/terminal/ACP via effectiveHost.
 */

const NAME = /^[A-Za-z0-9_.-]{1,100}$/;

export function remoteRepoRel(id: string): string | null {
  if (id === 'remote:.') return '';
  if (id.startsWith('remote:')) {
    const name = id.slice('remote:'.length);
    return NAME.test(name) && name !== '.' && name !== '..' ? name : null;
  }
  if (id.startsWith('remote-clone:')) {
    const [owner, repo, ...rest] = id.slice('remote-clone:'.length).split('/');
    if (!owner || !repo || rest.length || !NAME.test(owner) || !NAME.test(repo)) return null;
    return `.dockflow/repos/${owner}/${repo}`;
  }
  return null;
}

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

export async function remoteRepoExists(host: HostInfo, id: string): Promise<boolean> {
  const rel = remoteRepoRel(id);
  if (rel === null) return false;
  const out = await remoteExec(
    host,
    `[ -d ${remotePathExpr(host, rel)} ] && echo yes || echo no`,
  ).catch((error: unknown) => {
    ignoreCaughtError(
      'remote repo exists in remote repos',
      error,
      'optional remote data; the fallback renders without it',
    );
    return 'no';
  });
  return out.trim() === 'yes';
}

/** Clone on the remote with its own git credentials (SSH key/agent); no token leaves this server. */
export async function cloneRemoteRepo(host: HostInfo, owner: string, repo: string): Promise<void> {
  const dest = remotePathExpr(host, `.dockflow/repos/${owner}/${repo}`);
  const parent = remotePathExpr(host, `.dockflow/repos/${owner}`);
  await remoteExec(
    host,
    `mkdir -p ${parent} && GIT_TERMINAL_PROMPT=0 git clone -- ${shellQuote(`git@github.com:${owner}/${repo}.git`)} ${dest} ` +
      `|| { rm -rf ${dest}; GIT_TERMINAL_PROMPT=0 git clone -- ${shellQuote(`https://github.com/${owner}/${repo}.git`)} ${dest}; }`,
    { timeoutMs: 180_000 },
  );
}
