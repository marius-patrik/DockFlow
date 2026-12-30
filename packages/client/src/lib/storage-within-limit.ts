/** Storage cap check: 0 = unlimited. */
export function storageWithinLimit(usedBytes: number, limitMb: number): boolean {
  return limitMb <= 0 || usedBytes <= limitMb * 1024 * 1024;
}
