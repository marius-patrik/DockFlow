import { createPrivateKey, diffieHellman } from 'node:crypto';
import { xsalsa20poly1305 } from '@noble/ciphers/salsa.js';
import { boxKey } from './github-sealed-box-box-key';
import { publicKeyFromRaw } from './github-sealed-box-public-key-from-raw';
import { sealedNonce } from './github-sealed-box-sealed-nonce';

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
