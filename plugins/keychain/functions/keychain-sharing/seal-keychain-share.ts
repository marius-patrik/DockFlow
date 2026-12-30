import { bytesToBase64Url } from '../keychain-crypto/bytes-to-base64-url';
import { randomBytes } from '../keychain-crypto/random-bytes';
import { sealEnvelope } from '../keychain-crypto/seal-envelope';
import { utf8 } from '../keychain-crypto/utf8';
import type { SealedShare } from './keychain-share';

/** Seal a decrypted item payload (JSON text) for sharing. */
export function sealKeychainShare(payloadJson: string, itemId: string): SealedShare {
  const key = randomBytes(32);
  return {
    token: bytesToBase64Url(randomBytes(32)),
    shareKey: bytesToBase64Url(key),
    encryptedPayload: sealEnvelope(key, utf8(payloadJson), `keychain-share:${itemId}`),
  };
}
