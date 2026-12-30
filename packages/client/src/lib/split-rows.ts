import type { DiffHunk, DiffLine, SplitRow } from '@dockflow/lib/github-diff';
import { isWhitespaceOnlyChange } from './is-whitespace-only-change';

/**
 * Pair a hunk's lines into side-by-side rows: context lines mirror,
 * runs of deletes pair positionally with the following adds, leftovers
 * pad with null. Hunk/meta lines span both sides (left === right).
 */
export function splitRows(hunk: DiffHunk): SplitRow[] {
  const rows: SplitRow[] = [];
  const lines = hunk.lines;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] as DiffLine;
    if (line.kind === 'hunk' || line.kind === 'meta' || line.kind === 'context') {
      rows.push({ left: line, right: line, whitespaceOnly: false });
      index++;
      continue;
    }
    const deletes: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (index < lines.length && lines[index]?.kind === 'delete')
      deletes.push(lines[index++] as DiffLine);
    while (index < lines.length && lines[index]?.kind === 'add')
      adds.push(lines[index++] as DiffLine);
    const count = Math.max(deletes.length, adds.length);
    for (let pair = 0; pair < count; pair++) {
      const left = deletes[pair] ?? null;
      const right = adds[pair] ?? null;
      rows.push({
        left,
        right,
        whitespaceOnly: Boolean(left && right && isWhitespaceOnlyChange(left.text, right.text)),
      });
    }
  }
  return rows;
}
