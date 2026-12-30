import { base64UrlToBytes } from '../keychain-crypto/base64-url-to-bytes';
import { openEnvelope } from '../keychain-crypto/open-envelope';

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
