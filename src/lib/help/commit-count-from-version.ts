/** Commit count encoded in a version (`0.1.2314` -> 2314), or null on junk. */
export function commitCountFromVersion(version: unknown): number | null {
  if (typeof version !== 'string') return null;
  const match = /^\d+\.\d+\.(\d+)$/.exec(version);
  return match ? Number(match[1]) : null;
}
