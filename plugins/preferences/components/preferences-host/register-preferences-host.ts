import { preferencesHostState } from './preferences-host-state';
import type { PreferencesHost } from './preferences-host-types';

/** Register (merge) the client preferences host. Called by the client
 * glue before the panel module loads. */
export function registerPreferencesHost(partial: Partial<PreferencesHost>): void {
  preferencesHostState.host = { ...preferencesHostState.host, ...partial };
}
