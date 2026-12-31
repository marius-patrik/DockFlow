import { explorerHostState } from './explorer-host-state';
import type { ExplorerHost } from './explorer-host-types';

/** The registered explorer host, or the signed-out/local-only defaults. */
export function getExplorerHost(): ExplorerHost {
  return explorerHostState.host;
}
