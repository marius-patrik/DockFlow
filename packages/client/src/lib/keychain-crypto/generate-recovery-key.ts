import { CROCKFORD } from './crockford-alphabet';
import { randomBytes } from './random-bytes';

export function generateRecoveryKey(): { display: string; bytes: Uint8Array } {
  const bytes = randomBytes(20);
  let bits = 0;
  let value = 0;
  let encoded = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      encoded += CROCKFORD[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) encoded += CROCKFORD[(value << (5 - bits)) & 31];
  const groups = encoded.match(/.{1,4}/g) ?? [];
  return { display: groups.join('-'), bytes };
}
