import { browserHostState } from './browser-host-state';
import type { BrowserHost } from './browser-host-types';

/** Register (merge) the browser host. Called by the client glue
 * before the Browser panel module loads. */
export function registerBrowserHost(partial: Partial<BrowserHost>): void {
  browserHostState.host = { ...browserHostState.host, ...partial };
}
