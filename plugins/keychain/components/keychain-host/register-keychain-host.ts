import { keychainHostState } from './keychain-host-state';
import type { KeychainHost } from './keychain-host-types';

/** Register (merge) the client Keychain host. Called by the client glue
 * before the Keychain panel/bridge/share modules load. */
export function registerKeychainHost(partial: Partial<KeychainHost>): void {
  keychainHostState.host = { ...keychainHostState.host, ...partial };
}
