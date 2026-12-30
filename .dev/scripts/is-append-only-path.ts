/**
 * The named append-only files union may touch: the requests log
 * (one append-only file per day) and the what's-new entry parts
 * (entries only ever added). Everything else merges 3-way.
 */
export function isAppendOnlyPath(file: string): boolean {
  return (
    /^\.agents\/notes\/requests\/\d{4}-\d{2}-\d{2}\.md$/.test(file) ||
    /^packages\/client\/src\/lib\/help\/whats-new\/part-\d+\.ts$/.test(file)
  );
}
