import { browserHostState } from './browser-host-state';
import type { BrowserHost } from './browser-host-types';

/** Register (merge) the client browser host. Called by the client
 * glue before the panel module loads. */
export function registerBrowserHost(partial: Partial<BrowserHost>): void {
  browserHostState.host = { ...browserHostState.host, ...partial };
}
