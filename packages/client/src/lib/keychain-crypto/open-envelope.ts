import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { base64ToBytes } from './base64-to-bytes';
import { utf8 } from './utf8';

/** Decrypt base64(nonce || ciphertext); throws on wrong key / tampering. */
export function openEnvelope(key: Uint8Array, sealed: string, aad: string): Uint8Array {
  const bytes = base64ToBytes(sealed);
  if (bytes.length <= 24) throw new Error('Ciphertext too short');
  return xchacha20poly1305(key, bytes.slice(0, 24), utf8(aad)).decrypt(bytes.slice(24));
}
