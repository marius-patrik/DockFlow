/**
 * Quota gate for the upload reserve step (contracts §10): logical
 * size is charged per file version, dedup savings stay platform-side.
 * A null quota means unlimited. Throws before any bytes move.
 */
export function assertWithinQuota(input: {
  usedBytes: number;
  addBytes: number;
  quotaBytes: number | null;
}): void {
  const { usedBytes, addBytes, quotaBytes } = input;
  if (!Number.isSafeInteger(usedBytes) || usedBytes < 0) {
    throw new Error(`invalid usedBytes: ${usedBytes}`);
  }
  if (!Number.isSafeInteger(addBytes) || addBytes < 0) {
    throw new Error(`invalid addBytes: ${addBytes}`);
  }
  if (quotaBytes === null) return;
  if (!Number.isSafeInteger(quotaBytes) || quotaBytes < 0) {
    throw new Error(`invalid quotaBytes: ${quotaBytes}`);
  }
  if (usedBytes + addBytes > quotaBytes) {
    throw new Error(
      `storage quota exceeded: ${usedBytes} used + ${addBytes} new > ${quotaBytes} quota`,
    );
  }
}
