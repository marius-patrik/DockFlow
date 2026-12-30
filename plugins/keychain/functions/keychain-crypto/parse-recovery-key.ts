import { CROCKFORD } from './crockford-alphabet';

/** Parse a typed recovery key; tolerant of dashes, spaces and O/I/L typos. */
export function parseRecoveryKey(input: string): Uint8Array {
  const normalized = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replaceAll('O', '0')
    .replace(/[IL]/g, '1');
  if (normalized.length !== 32) throw new Error('Recovery key must be 32 characters');
  const bytes = new Uint8Array(20);
  let bits = 0;
  let value = 0;
  let index = 0;
  for (const char of normalized) {
    const digit = CROCKFORD.indexOf(char);
    if (digit < 0) throw new Error(`Invalid recovery key character: ${char}`);
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bytes[index++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return bytes;
}
