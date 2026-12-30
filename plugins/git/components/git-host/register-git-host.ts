import { gitHostState } from './git-host-state';
import type { GitHost } from './git-host-types';

/** Register (merge) the client git host. Called by the client glue
 * before the Source Control panel module loads. */
export function registerGitHost(partial: Partial<GitHost>): void {
  gitHostState.host = { ...gitHostState.host, ...partial };
}
