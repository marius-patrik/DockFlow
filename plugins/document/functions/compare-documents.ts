import { normalizeRevision } from './normalize-revision';
import type { DocumentRevision, RevisionKind } from './review';

function tokenize(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

/** Word-level diff (LCS) of two texts as insert/delete revisions. */
export function compareDocuments(
  original: string,
  revised: string,
  options: { author?: string; ignoreCase?: boolean; ignoreWhitespace?: boolean } = {},
): DocumentRevision[] {
  const norm = (t: string) => {
    let out = options.ignoreWhitespace ? t.replace(/\s+/g, ' ') : t;
    if (options.ignoreCase) out = out.toLowerCase();
    return out;
  };
  const a = tokenize(norm(original));
  const b = tokenize(norm(revised));
  const m = a.length;
  const n = b.length;
  // Cap the DP table; beyond this, fall back to whole-text replace.
  if (m * n > 4_000_000) {
    return original === revised
      ? []
      : [
          normalizeRevision({
            kind: 'delete',
            author: options.author,
            text: original.slice(0, 2000),
          }),
          normalizeRevision({
            kind: 'insert',
            author: options.author,
            text: revised.slice(0, 2000),
          }),
        ];
  }
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      dp[i]![j] =
        a[i] === b[j]
          ? (dp[i + 1]![j + 1] ?? 0) + 1
          : Math.max(dp[i + 1]![j] ?? 0, dp[i]![j + 1] ?? 0);
  const revisions: DocumentRevision[] = [];
  let pending: { kind: RevisionKind; text: string } | null = null;
  const flush = () => {
    if (pending && pending.text.trim())
      revisions.push(
        normalizeRevision({
          kind: pending.kind,
          author: options.author,
          text: pending.text.trim(),
        }),
      );
    pending = null;
  };
  const push = (kind: RevisionKind, text: string) => {
    if (pending?.kind === kind) pending.text += text;
    else {
      flush();
      pending = { kind, text };
    }
  };
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      flush();
      i++;
      j++;
    } else if ((dp[i + 1]![j] ?? 0) >= (dp[i]![j + 1] ?? 0)) push('delete', a[i++] ?? '');
    else push('insert', b[j++] ?? '');
  }
  while (i < m) push('delete', a[i++] ?? '');
  while (j < n) push('insert', b[j++] ?? '');
  flush();
  return revisions;
}
