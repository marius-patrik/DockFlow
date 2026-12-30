import { vectorHostState } from './vector-host-state';
import type { VectorHost } from './vector-host-types';

/** The registered vector host, or the signed-out defaults. */
export function getVectorHost(): VectorHost {
  return vectorHostState.host;
}
