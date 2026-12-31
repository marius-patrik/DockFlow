import { diffieHellman, generateKeyPairSync, type KeyObject } from 'node:crypto';
import { xsalsa20poly1305 } from '@noble/ciphers/salsa.js';
import { boxKey } from './github-sealed-box-box-key';
import { publicKeyFromRaw } from './github-sealed-box-public-key-from-raw';
import { sealedNonce } from './github-sealed-box-sealed-nonce';

function rawPublicKey(key: KeyObject): Uint8Array {
  const jwk = key.export({ format: 'jwk' }) as { x?: string | undefined };
  if (!jwk.x) throw new Error('X25519 public key export failed');
  return new Uint8Array(Buffer.from(jwk.x, 'base64url'));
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
