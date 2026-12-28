/** Commit count encoded in a version: parts sum (`3.6340.4` -> 6347), or null on junk. */
export function commitCountFromVersion(version: unknown): number | null {
  if (typeof version !== 'string') return null;
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return match ? Number(match[1]) + Number(match[2]) + Number(match[3]) : null;
}
