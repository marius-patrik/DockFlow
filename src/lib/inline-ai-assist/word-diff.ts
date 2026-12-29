import type { WordDiffSegment } from './inline-ai-assist-types';

/** Split into word and whitespace tokens so spacing diffs stay visible. */
function tokenise(text: string): string[] {
  return text.match(/\s+|\S+/g) ?? [];
}

/**
 * Word-level diff (UX §18 inline AI assist): longest-common-subsequence
 * over word/whitespace tokens, merged into same/added/removed runs so
 * the suggestion renders as one readable redline. Applying the
 * same+added runs reproduces the suggestion exactly; same+removed
 * reproduces the original.
 */
export function wordDiff(original: string, suggestion: string): WordDiffSegment[] {
  const a = tokenise(original);
  const b = tokenise(suggestion);
  // LCS lengths table; long fields stay small (commit messages, PR
  // bodies), and the server caps input length before this runs.
  const lengths: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      const row = lengths[i];
      if (row) {
        row[j] =
          a[i] === b[j]
            ? (lengths[i + 1]?.[j + 1] ?? 0) + 1
            : Math.max(lengths[i + 1]?.[j] ?? 0, lengths[i]?.[j + 1] ?? 0);
      }
    }
  }
  const segments: WordDiffSegment[] = [];
  const push = (kind: WordDiffSegment['kind'], text: string) => {
    const last = segments[segments.length - 1];
    if (last && last.kind === kind) last.text += text;
    else segments.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push('same', a[i] as string);
      i += 1;
      j += 1;
    } else if ((lengths[i + 1]?.[j] ?? 0) >= (lengths[i]?.[j + 1] ?? 0)) {
      push('removed', a[i] as string);
      i += 1;
    } else {
      push('added', b[j] as string);
      j += 1;
    }
  }
  for (; i < a.length; i += 1) push('removed', a[i] as string);
  for (; j < b.length; j += 1) push('added', b[j] as string);
  return segments;
}
