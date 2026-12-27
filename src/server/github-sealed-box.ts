import { createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync } from 'node:crypto';
import { hsalsa, xsalsa20poly1305 } from '@noble/ciphers/salsa.js';
import { blake2b } from '@noble/hashes/blake2.js';

/**
 * Libsodium sealed box (crypto_box_seal) for GitHub Actions secrets:
 * GitHub publishes a Curve25519 public key and expects
 * base64(ephemeralPublicKey || crypto_box_easy(value, nonce, recipient,
 * ephemeralSecret)) with nonce = BLAKE2b-192(ephemeralPk || recipientPk).
 * crypto_box_easy is XSalsa20-Poly1305 (secretbox) keyed by
 * HSalsa20(X25519 shared secret, zero nonce) — the "beforenm" step.
 * Implemented with Node X25519 + @noble/ciphers; no new dependency.
 */

const SIGMA = new Uint32Array([0x61707865, 0x3320646e, 0x79622d32, 0x6b206574]);

function words(bytes: Uint8Array): Uint32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Uint32Array(bytes.byteLength / 4);
  for (let i = 0; i < out.length; i++) out[i] = view.getUint32(i * 4, true);
  return out;
}

function bytesOf(wordsIn: Uint32Array): Uint8Array {
  const out = new Uint8Array(wordsIn.length * 4);
  const view = new DataView(out.buffer);
  for (let i = 0; i < wordsIn.length; i++) view.setUint32(i * 4, wordsIn[i] ?? 0, true);
  return out;
}

/** HSalsa20(key, 16-byte input) — noble exports hsalsa over word arrays. */
function hsalsa20(key: Uint8Array, input: Uint8Array): Uint8Array {
  const out = new Uint32Array(8);
  hsalsa(SIGMA, words(key), words(input), out);
  return bytesOf(out);
}

function rawPublicKey(key: ReturnType<typeof generateKeyPairSync>['publicKey']): Uint8Array {
  const jwk = key.export({ format: 'jwk' }) as { x?: string | undefined };
  if (!jwk.x) throw new Error('X25519 public key export failed');
  return new Uint8Array(Buffer.from(jwk.x, 'base64url'));
}

function publicKeyFromRaw(raw: Uint8Array) {
  return createPublicKey({
    key: { kty: 'OKP', crv: 'X25519', x: Buffer.from(raw).toString('base64url') },
    format: 'jwk',
  });
}

function privateKeyFromRaw(raw: Uint8Array, publicRaw: Uint8Array) {
  return createPrivateKey({
    key: {
      kty: 'OKP',
      crv: 'X25519',
      x: Buffer.from(publicRaw).toString('base64url'),
      d: Buffer.from(raw).toString('base64url'),
    },
    format: 'jwk',
  });
}

function boxKey(sharedSecret: Uint8Array): Uint8Array {
  return hsalsa20(sharedSecret, new Uint8Array(16));
}

function sealedNonce(ephemeralPk: Uint8Array, recipientPk: Uint8Array): Uint8Array {
  const joined = new Uint8Array(ephemeralPk.length + recipientPk.length);
  joined.set(ephemeralPk);
  joined.set(recipientPk, ephemeralPk.length);
  return blake2b(joined, { dkLen: 24 });
}

/** Encrypt a secret value for a GitHub public key (base64). Returns base64. */
export async function sealGitHubSecret(publicKeyBase64: string, value: string): Promise<string> {
  const recipientPk = new Uint8Array(Buffer.from(publicKeyBase64, 'base64'));
  if (recipientPk.length !== 32) throw new Error('GitHub public key must be 32 bytes');
  const ephemeral = generateKeyPairSync('x25519');
  const ephemeralPk = rawPublicKey(ephemeral.publicKey);
  const shared = new Uint8Array(
    diffieHellman({ privateKey: ephemeral.privateKey, publicKey: publicKeyFromRaw(recipientPk) }),
  );
  const nonce = sealedNonce(ephemeralPk, recipientPk);
  const ciphertext = xsalsa20poly1305(boxKey(shared), nonce).encrypt(
    new TextEncoder().encode(value),
  );
  const sealed = new Uint8Array(ephemeralPk.length + ciphertext.length);
  sealed.set(ephemeralPk);
  sealed.set(ciphertext, ephemeralPk.length);
  return Buffer.from(sealed).toString('base64');
}

/** Inverse of sealGitHubSecret, exported for tests/smoke verification. */
export async function openSealedGitHubSecret(
  recipientSecretRaw: Uint8Array,
  recipientPk: Uint8Array,
  sealedBase64: string,
): Promise<string> {
  const sealed = new Uint8Array(Buffer.from(sealedBase64, 'base64'));
  const ephemeralPk = sealed.slice(0, 32);
  const ciphertext = sealed.slice(32);
  const shared = new Uint8Array(
    diffieHellman({
      privateKey: privateKeyFromRaw(recipientSecretRaw, recipientPk),
      publicKey: publicKeyFromRaw(ephemeralPk),
    }),
  );
  const nonce = sealedNonce(ephemeralPk, recipientPk);
  const plaintext = xsalsa20poly1305(boxKey(shared), nonce).decrypt(ciphertext);
  return new TextDecoder().decode(plaintext);
}
