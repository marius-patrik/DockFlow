import { forgeHostState } from './forge-host-state';
import type { ForgeHost } from './forge-host-types';

/** Register (merge) the client forge host. Called by the client glue
 * before the Repository panel module loads. */
export function registerForgeHost(partial: Partial<ForgeHost>): void {
  forgeHostState.host = { ...forgeHostState.host, ...partial };
}
