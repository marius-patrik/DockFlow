/** Inverse values restoring a row edit: only keys the edit changed. */
export function inverseRowValues(
  before: Record<string, unknown>,
  values: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.keys(values)
      .filter((key) => key in before)
      .map((key) => [key, before[key]]),
  );
}

/** Re-insert payload restoring a deleted row, known columns only. */
export function rowSnapshot(
  row: Record<string, unknown>,
  columns: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(columns.filter((name) => name in row).map((name) => [name, row[name]]));
}
