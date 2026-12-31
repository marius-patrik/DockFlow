import type { DiffHunk, DiffLine } from '@dockflow/lib/github-diff';
import { isWhitespaceOnlyChange } from './is-whitespace-only-change';

/**
 * Unified lines with whitespace-only delete/add pairs removed (the
 * "ignore whitespace" toggle). Pairing is positional within each
 * delete-run/add-run, matching splitRows.
 */
export function filterWhitespaceOnly(hunk: DiffHunk): DiffLine[] {
  const kept: DiffLine[] = [];
  const lines = hunk.lines;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] as DiffLine;
    if (line.kind !== 'delete' && line.kind !== 'add') {
      kept.push(line);
      index++;
      continue;
    }
    const deletes: DiffLine[] = [];
    const adds: DiffLine[] = [];
    while (index < lines.length && lines[index]?.kind === 'delete')
      deletes.push(lines[index++] as DiffLine);
    while (index < lines.length && lines[index]?.kind === 'add')
      adds.push(lines[index++] as DiffLine);
    const paired = Math.min(deletes.length, adds.length);
    deletes.forEach((entry, pair) => {
      if (pair >= paired || !isWhitespaceOnlyChange(entry.text, adds[pair]?.text ?? ''))
        kept.push(entry);
    });
    adds.forEach((entry, pair) => {
      if (pair >= paired || !isWhitespaceOnlyChange(deletes[pair]?.text ?? '', entry.text))
        kept.push(entry);
    });
  }
  return kept;
}
