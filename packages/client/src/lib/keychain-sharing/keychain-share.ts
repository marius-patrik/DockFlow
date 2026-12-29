/**
 * Keychain sharing with expiry (PLAN row 79): an item is re-sealed
 * client-side under a fresh random share key; the server stores only
 * the ciphertext plus a hash of the share token, an expiry, an optional
 * view cap and a revoked flag. The link carries token + share key in
 * the URL fragment, which browsers never send to the server — redeeming
 * returns ciphertext the recipient opens locally. Expired, revoked or
 * burned (view cap reached) shares stop resolving immediately.
 * Defaults come from `keychain.shareDefaultExpiryHours` /
 * `keychain.shareMaxViews`; every share can override them.
 * Form follows function.
 */

import { base64UrlToBytes } from '../keychain-crypto/base64-url-to-bytes';
import { bytesToBase64Url } from '../keychain-crypto/bytes-to-base64-url';
import { openEnvelope } from '../keychain-crypto/open-envelope';
import { randomBytes } from '../keychain-crypto/random-bytes';
import { sealEnvelope } from '../keychain-crypto/seal-envelope';
import { utf8 } from '../keychain-crypto/utf8';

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

export function keychainShareStatus(
  share: Pick<KeychainShareRecord, 'expiresAt' | 'maxViews' | 'viewCount' | 'revokedAt'>,
  now: number,
): KeychainShareStatus {
  if (share.revokedAt) return 'revoked';
  if (Date.parse(share.expiresAt) <= now) return 'expired';
  if (share.maxViews > 0 && share.viewCount >= share.maxViews) return 'burned';
  return 'active';
}

/** Resolve expiry/max-views from per-share overrides over settings defaults. */
export function resolveShareLimits(input: {
  expiryHours?: number | undefined;
  maxViews?: number | undefined;
  defaultExpiryHours: number;
  defaultMaxViews: number;
  now: number;
}): { expiresAt: Date; maxViews: number } {
  const hours = Math.min(8760, Math.max(1, input.expiryHours ?? input.defaultExpiryHours));
  const maxViews = Math.min(1000, Math.max(0, Math.floor(input.maxViews ?? input.defaultMaxViews)));
  return { expiresAt: new Date(input.now + hours * 3_600_000), maxViews };
}

export interface SealedShare {
  /** Server lookup token (only its hash is stored). */
  token: string;
  /** Share key for the link fragment; never sent to the server. */
  shareKey: string;
  encryptedPayload: string;
}

/** Seal a decrypted item payload (JSON text) for sharing. */
export function sealKeychainShare(payloadJson: string, itemId: string): SealedShare {
  const key = randomBytes(32);
  return {
    token: bytesToBase64Url(randomBytes(32)),
    shareKey: bytesToBase64Url(key),
    encryptedPayload: sealEnvelope(key, utf8(payloadJson), `keychain-share:${itemId}`),
  };
}

/** Open a redeemed share ciphertext with the link-fragment key. */
export function openKeychainShare(
  encryptedPayload: string,
  shareKey: string,
  itemId: string,
): string {
  const plain = openEnvelope(
    base64UrlToBytes(shareKey),
    encryptedPayload,
    `keychain-share:${itemId}`,
  );
  return new TextDecoder().decode(plain);
}

/** Share link: token + key ride in the fragment, never in the query. */
export function buildKeychainShareLink(origin: string, sealed: SealedShare): string {
  return `${origin}/#keychain-share=${sealed.token}.${sealed.shareKey}`;
}

export function parseKeychainShareLink(hash: string): { token: string; shareKey: string } | null {
  const match = hash.match(/keychain-share=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/);
  return match ? { token: match[1] as string, shareKey: match[2] as string } : null;
}
