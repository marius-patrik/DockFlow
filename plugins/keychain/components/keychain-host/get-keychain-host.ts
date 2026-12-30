import { keychainHostState } from './keychain-host-state';
import type { KeychainHost } from './keychain-host-types';

/** The registered Keychain host, or the signed-out/local-only defaults. */
export function getKeychainHost(): KeychainHost {
  return keychainHostState.host;
}
