import { browserHostState } from './browser-host-state';
import type { BrowserHost } from './browser-host-types';

/** The registered browser host, or the signed-out defaults. */
export function getBrowserHost(): BrowserHost {
  return browserHostState.host;
}
