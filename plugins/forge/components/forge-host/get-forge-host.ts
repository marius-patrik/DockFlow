import { forgeHostState } from './forge-host-state';
import type { ForgeHost } from './forge-host-types';

/** The registered forge host, or the signed-out/local-only defaults. */
export function getForgeHost(): ForgeHost {
  return forgeHostState.host;
}
