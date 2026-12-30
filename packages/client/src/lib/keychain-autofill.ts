import type { HostMatch } from './keychain-bridge-validation';

export type { HostMatch } from './keychain-bridge-validation';

export const MATCH_RANK: Record<HostMatch, number> = { exact: 0, subdomain: 1, none: 2 };

export interface FillPayload {
  itemId: string;
  title: string;
  username: string;
  password: string;
  /** Current TOTP code when the login has one, else null. */
  totp: string | null;
}

export interface SaveLoginCandidate {
  host: string;
  username: string;
  password: string;
  /** Existing item to update when the username already exists for the host. */
  existingItemId: string | null;
  /** 'new' = unknown login, 'changed' = known username, different password. */
  reason: 'new' | 'changed';
}
