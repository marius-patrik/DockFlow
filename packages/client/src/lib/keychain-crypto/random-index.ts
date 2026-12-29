/**
 * Uniform index in [0, bound) via rejection sampling (no modulo bias).
 * Samples enough bytes for the bound: a single byte cannot cover bounds
 * above 256 (the 948-word passphrase list made the rejection limit 0 and
 * looped forever — code review 2026-12-27, critical #5).
 */
export function randomIndex(bound: number): number {
  if (!Number.isSafeInteger(bound) || bound < 1 || bound > 2 ** 32) {
    throw new RangeError(`randomIndex bound out of range: ${bound}`);
  }
  if (bound === 1) return 0;
  const byteCount = bound <= 256 ? 1 : bound <= 65_536 ? 2 : bound <= 16_777_216 ? 3 : 4;
  const range = 256 ** byteCount;
  const limit = Math.floor(range / bound) * bound;
  const bytes = new Uint8Array(byteCount);
  let value: number;
  do {
    crypto.getRandomValues(bytes);
    value = 0;
    for (const byte of bytes) value = value * 256 + byte;
  } while (value >= limit);
  return value % bound;
}
