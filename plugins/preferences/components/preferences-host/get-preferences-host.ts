import { preferencesHostState } from './preferences-host-state';
import type { PreferencesHost } from './preferences-host-types';

/** The registered preferences host, or the signed-out defaults. */
export function getPreferencesHost(): PreferencesHost {
  return preferencesHostState.host;
}
