import { blake2b } from '@noble/hashes/blake2.js';

export function sealedNonce(ephemeralPk: Uint8Array, recipientPk: Uint8Array): Uint8Array {
  const joined = new Uint8Array(ephemeralPk.length + recipientPk.length);
  joined.set(ephemeralPk);
  joined.set(recipientPk, ephemeralPk.length);
  return blake2b(joined, { dkLen: 24 });
}
