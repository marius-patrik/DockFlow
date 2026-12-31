/** Throw naming every missing piece; packaging writes no archive. */
export function assertArchiveComplete(missing: readonly string[]): void {
  if (missing.length > 0)
    throw new Error(
      `package-server: incomplete archive, refusing to package; missing: ${[...missing].sort().join(', ')}`,
    );
}
