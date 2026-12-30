import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec } from './remote-exec';
import { remotePathExpr } from './remote-path-expr';
import { shellQuote } from './shell-quote';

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
