import { gitHostState } from './git-host-state';
import type { GitHost } from './git-host-types';

/** The registered git host, or the signed-out/local-only defaults. */
export function getGitHost(): GitHost {
  return gitHostState.host;
}
