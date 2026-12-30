import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec } from './remote-exec';
import { remotePathExpr } from './remote-path-expr';
import { shellQuote } from './shell-quote';

export const NO_REPO = /not a git repository/i;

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
