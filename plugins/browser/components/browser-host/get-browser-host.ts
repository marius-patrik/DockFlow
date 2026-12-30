import { browserHostState } from './browser-host-state';
import type { BrowserHost } from './browser-host-types';

/** The registered browser host, or the signed-out/local-only defaults. */
export function getBrowserHost(): BrowserHost {
  return browserHostState.host;
}
