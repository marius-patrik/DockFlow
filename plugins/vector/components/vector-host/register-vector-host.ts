import { vectorHostState } from './vector-host-state';
import type { VectorHost } from './vector-host-types';

/** Register (merge) the client vector host. Called by the client glue
 * before the panel module loads. */
export function registerVectorHost(partial: Partial<VectorHost>): void {
  vectorHostState.host = { ...vectorHostState.host, ...partial };
}
