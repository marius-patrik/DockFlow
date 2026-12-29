/** Write verified backup entries back to local storage; returns the count. */
export function restoreBackupEntries(
  storage: Pick<Storage, 'setItem'>,
  entries: readonly (readonly [string, string])[],
): number {
  for (const [key, value] of entries) storage.setItem(key, value);
  return entries.length;
}
