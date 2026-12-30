/** Count TOC entries in `pg_restore --list` output (non-comment lines). */
export function countTocEntries(listOutput: string): number {
  return listOutput.split('\n').filter((line) => line.trim() !== '' && !line.startsWith(';'))
    .length;
}
