import type { KeychainShareRecord, KeychainShareStatus } from './keychain-share';

export function keychainShareStatus(
  share: Pick<KeychainShareRecord, 'expiresAt' | 'maxViews' | 'viewCount' | 'revokedAt'>,
  now: number,
): KeychainShareStatus {
  if (share.revokedAt) return 'revoked';
  if (Date.parse(share.expiresAt) <= now) return 'expired';
  if (share.maxViews > 0 && share.viewCount >= share.maxViews) return 'burned';
  return 'active';
}
