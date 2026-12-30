import { slideHostState } from './slide-host-state';
import type { SlideHost } from './slide-host-types';

/** Register (merge) the slide host. Called by the client glue
 * before the Slide panel module loads. */
export function registerSlideHost(partial: Partial<SlideHost>): void {
  slideHostState.host = { ...slideHostState.host, ...partial };
}
