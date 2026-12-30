import { preferencesHostState } from './preferences-host-state';
import type { PreferencesHost } from './preferences-host-types';

/** The registered Preferences host, or the signed-out/local-only defaults. */
export function getPreferencesHost(): PreferencesHost {
  return preferencesHostState.host;
}
