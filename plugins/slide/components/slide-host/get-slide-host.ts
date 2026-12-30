import { slideHostState } from './slide-host-state';
import type { SlideHost } from './slide-host-types';

/** The registered slide host, or the signed-out/local-only defaults. */
export function getSlideHost(): SlideHost {
  return slideHostState.host;
}
