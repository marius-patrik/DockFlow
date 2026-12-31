export interface KeychainShareRecord {
  id: string;
  itemId: string;
  title: string;
  type: string;
  expiresAt: string;
  maxViews: number;
  viewCount: number;
  revokedAt: string | null;
  createdAt: string;
}

export type KeychainShareStatus = 'active' | 'expired' | 'revoked' | 'burned';

export interface SealedShare {
  /** Server lookup token (only its hash is stored). */
  token: string;
  /** Share key for the link fragment; never sent to the server. */
  shareKey: string;
  encryptedPayload: string;
}
export { buildKeychainShareLink } from './build-keychain-share-link';
export { openKeychainShare } from './open-keychain-share';
export { parseKeychainShareLink } from './parse-keychain-share-link';
export { sealKeychainShare } from './seal-keychain-share';
