/**
 * Row-level data diff between two environments (§20 Database): rows are
 * matched by their key columns (the primary key when the table has
 * one, otherwise every column, which turns edits into add/remove
 * pairs). Duplicate keys match in order and any surplus row on either
 * side is reported added/removed, never silently dropped. Values
 * compare by a stable serialisation so 1 and "1", null
 * and missing, and object key order never produce phantom changes.
 */
export interface RowChange {
  column: string;
  before: unknown;
  after: unknown;
}

export interface ChangedRow {
  key: Record<string, unknown>;
  changes: RowChange[];
}

export interface RowsDiff {
  added: Record<string, unknown>[];
  removed: Record<string, unknown>[];
  changed: ChangedRow[];
  unchangedCount: number;
}

function stableValue(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (value instanceof Date) return `date:${value.toISOString()}`;
  if (typeof value === 'object') {
    if (Array.isArray(value)) return `[${value.map(stableValue).join(',')}]`;
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    return `{${entries.map(([key, entry]) => `${key}:${stableValue(entry)}`).join(',')}}`;
  }
  return `${typeof value}:${String(value)}`;
}

export function diffRows(
  left: readonly Record<string, unknown>[],
  right: readonly Record<string, unknown>[],
  keyColumns: readonly string[],
  columns: readonly string[],
): RowsDiff {
  const keyOf = (row: Record<string, unknown>) =>
    keyColumns.map((column) => stableValue(row[column])).join('\u0000');
  const rightByKey = new Map<string, Record<string, unknown>[]>();
  for (const row of right) {
    const key = keyOf(row);
    const queue = rightByKey.get(key);
    if (queue) queue.push(row);
    else rightByKey.set(key, [row]);
  }
  const diff: RowsDiff = { added: [], removed: [], changed: [], unchangedCount: 0 };
  for (const row of left) {
    const key = keyOf(row);
    const counterpart = rightByKey.get(key)?.shift();
    if (!counterpart) {
      diff.removed.push(row);
      continue;
    }
    const changes: RowChange[] = [];
    for (const column of columns) {
      if (stableValue(row[column]) !== stableValue(counterpart[column])) {
        changes.push({ column, before: row[column], after: counterpart[column] });
      }
    }
    if (changes.length === 0) diff.unchangedCount += 1;
    else
      diff.changed.push({
        key: Object.fromEntries(keyColumns.map((column) => [column, row[column]])),
        changes,
      });
  }
  for (const queue of rightByKey.values()) diff.added.push(...queue);
  return diff;
}
