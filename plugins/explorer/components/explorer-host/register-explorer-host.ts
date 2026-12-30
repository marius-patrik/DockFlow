import { explorerHostState } from './explorer-host-state';
import type { ExplorerHost } from './explorer-host-types';

/** Register (merge) the explorer host. Called by the client glue
 * before the Explorer surfaces load. */
export function registerExplorerHost(partial: Partial<ExplorerHost>): void {
  explorerHostState.host = { ...explorerHostState.host, ...partial };
}
