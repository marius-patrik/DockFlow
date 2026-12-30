import { preferencesHostState } from './preferences-host-state';
import type { PreferencesHost } from './preferences-host-types';

/** Register (merge) the client Preferences host. Called by the client glue
 * before the Preferences panel/editors/settings button load. */
export function registerPreferencesHost(partial: Partial<PreferencesHost>): void {
  preferencesHostState.host = { ...preferencesHostState.host, ...partial };
}
