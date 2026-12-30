/**
 * Fractional order keys (database.md §1): stable text keys for
 * ordered rows (playlist items today; sheet row/col keys, kanban,
 * layers and pins adopt the same mechanism when their tables land)
 * so inserting or moving one row mints a midpoint key between its
 * neighbours instead of renumbering every following row.
 *
 * A key is a base-36 fraction `0.<digits>` over `0-9a-z`, compared
 * lexicographically (byte order; SQL reads use `collate "C"` or the
 * unique index on `(playlist_id, order_key)`). Keys never end in
 * `0`: `a` and `a0` are the same fraction, so a trailing zero would
 * leave no midpoint between equal-valued neighbours. The schema
 * CHECKs enforce charset + no trailing zero + length cap.
 */
export const ORDER_KEY_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
export const ORDER_KEY_MAX_LENGTH = 64;

const BASE = ORDER_KEY_ALPHABET.length;

function digitValue(char: string): number {
  const value = ORDER_KEY_ALPHABET.indexOf(char);
  if (value < 0) throw new RangeError(`order key: invalid character ${JSON.stringify(char)}`);
  return value;
}

/** True when `key` is a storable fractional order key. */
export function isOrderKey(key: string): boolean {
  return (
    key.length > 0 &&
    key.length <= ORDER_KEY_MAX_LENGTH &&
    !key.endsWith('0') &&
    [...key].every((char) => ORDER_KEY_ALPHABET.includes(char))
  );
}

function assertOrderKey(key: string, label: string): void {
  if (!isOrderKey(key)) throw new RangeError(`order key: ${label} is not a valid key: ${key}`);
}

/**
 * A key strictly between `before` and `after` (either may be null
 * for the open end). Throws when the bounds are invalid or not
 * ordered — a caller minting between equal/reversed neighbours has
 * a bug, and failing closed beats storing a duplicate key.
 */
export function orderKeyBetween(before: string | null, after: string | null): string {
  if (before !== null) assertOrderKey(before, 'before');
  if (after !== null) assertOrderKey(after, 'after');
  if (before !== null && after !== null && before >= after) {
    throw new RangeError(`order key: bounds out of order: ${before} >= ${after}`);
  }
  let result = '';
  const tightLow = true;
  let tightHigh = true;
  for (let index = 0; index < ORDER_KEY_MAX_LENGTH; index++) {
    const lowDigit = tightLow
      ? before !== null && index < before.length
        ? digitValue(before[index] as string)
        : 0
      : 0;
    const highDigit = tightHigh
      ? after !== null
        ? index < after.length
          ? digitValue(after[index] as string)
          : 0
        : BASE
      : BASE;
    if (highDigit - lowDigit > 1) {
      const mid = lowDigit + Math.floor((highDigit - lowDigit) / 2);
      result += ORDER_KEY_ALPHABET[mid];
      return result;
    }
    // No room at this digit: follow the low bound and go deeper.
    result += ORDER_KEY_ALPHABET[lowDigit];
    if (lowDigit < highDigit) tightHigh = false;
  }
  throw new RangeError('order key: neighbours too close; rebalance the list');
}

/**
 * `count` evenly spread keys for a full-list rewrite (playlist sync
 * from the JSONB cache, initial backfill): fixed width with headroom
 * between neighbours so later midpoint inserts stay short.
 */
export function orderKeysForCount(count: number): string[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError(`order key: count must be a non-negative integer, got ${count}`);
  }
  if (count === 0) return [];
  let width = 1;
  while (BASE ** width < (count + 1) * 8) width++;
  const step = Math.floor(BASE ** width / (count + 1));
  const keys: string[] = [];
  for (let index = 0; index < count; index++) {
    let value = (index + 1) * step;
    if (value % BASE === 0) value += 1; // never end in '0'; step >= 8 keeps order
    keys.push(value.toString(BASE).padStart(width, '0'));
  }
  return keys;
}
