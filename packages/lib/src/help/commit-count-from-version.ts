/** Build number encoded in a version: the patch part (`0.1.7915` -> 7915), or null on junk. */
export function commitCountFromVersion(version: unknown): number | null {
  if (typeof version !== 'string') return null;
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match ? Number(match[3]) : null;
}
