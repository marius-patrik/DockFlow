import { createPublicKey } from 'node:crypto';

export function publicKeyFromRaw(raw: Uint8Array) {
  return createPublicKey({
    key: { kty: 'OKP', crv: 'X25519', x: Buffer.from(raw).toString('base64url') },
    format: 'jwk',
  });
}
