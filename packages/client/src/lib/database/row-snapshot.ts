/** Re-insert payload restoring a deleted row, known columns only. */
export function rowSnapshot(
  row: Record<string, unknown>,
  columns: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(columns.filter((name) => name in row).map((name) => [name, row[name]]));
}
