import type { SaveLoginCandidate } from '@dockflow/plugin-keychain/functions/keychain-autofill';
import type {
  DecryptedItem,
  LoginPayload,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import { matchLoginsForHost } from './match-logins-for-host';

/**
 * Decide whether a submitted login should trigger the save prompt.
 * Returns null when the exact credentials are already stored.
 */
export function detectSaveCandidate(
  items: DecryptedItem[],
  host: string,
  username: string,
  password: string,
): SaveLoginCandidate | null {
  if (!host || !password) return null;
  const matches = matchLoginsForHost(items, host);
  const sameUser = matches.find(
    (item) => item.record.username.toLowerCase() === username.trim().toLowerCase(),
  );
  if (sameUser) {
    if ((sameUser.payload as LoginPayload).password === password) return null;
    return { host, username, password, existingItemId: sameUser.record.id, reason: 'changed' };
  }
  return { host, username, password, existingItemId: null, reason: 'new' };
}
