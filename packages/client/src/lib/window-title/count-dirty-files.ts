/** Unsaved editor files in the store's per-path dirty map. */
export function countDirtyFiles(dirtyFiles: Record<string, boolean>): number {
  let count = 0;
  for (const dirty of Object.values(dirtyFiles)) {
    if (dirty) count += 1;
  }
  return count;
}
