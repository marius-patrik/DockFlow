import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { bytesToBase64 } from './bytes-to-base64';
import { concatBytes } from './concat-bytes';
import { randomBytes } from './random-bytes';
import { utf8 } from './utf8';

/** Encrypt and return base64(nonce || ciphertext). Nonce is always fresh. */
export function sealEnvelope(key: Uint8Array, plaintext: Uint8Array, aad: string): string {
  const nonce = randomBytes(24);
  const ciphertext = xchacha20poly1305(key, nonce, utf8(aad)).encrypt(plaintext);
  return bytesToBase64(concatBytes(nonce, ciphertext));
}
