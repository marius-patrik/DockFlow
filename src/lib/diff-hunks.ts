/**
 * Unified-diff hunk splitting for per-hunk review (.agents/notes/plans/
 * context-bus.md §5/§7 slice 4). Pure: the server re-derives hunks from
 * `git diff` output and builds a single-hunk patch for `git apply`, so
 * the client only ever names {path, staged, hunkIndex, action}.
 */

export interface DiffHunk {
  /** `@@ -a,b +c,d @@` header line. */
  header: string;
  /** Hunk body lines (context/+/-), without the header. */
  lines: string[];
  additions: number;
  deletions: number;
}

export interface FileDiff {
  /** `diff --git …` preamble lines (index, ---/+++, mode changes). */
  preamble: string[];
  hunks: DiffHunk[];
}

/** Split one file's unified diff into preamble + hunks. */
export function splitFileDiff(diff: string): FileDiff {
  const preamble: string[] = [];
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('@@ ')) {
      current = { header: line, lines: [], additions: 0, deletions: 0 };
      hunks.push(current);
    } else if (current) {
      if (line.startsWith('diff --git ')) {
        current = null;
        preamble.push(line);
      } else {
        current.lines.push(line);
        if (line.startsWith('+') && !line.startsWith('+++')) current.additions += 1;
        if (line.startsWith('-') && !line.startsWith('---')) current.deletions += 1;
      }
    } else if (line) {
      preamble.push(line);
    }
  }
  // Trailing empty line from the final newline is not hunk content.
  for (const hunk of hunks) {
    while (hunk.lines.length > 0 && hunk.lines[hunk.lines.length - 1] === '') hunk.lines.pop();
  }
  return { preamble, hunks };
}

/** A standalone patch carrying exactly one hunk, for `git apply`. */
export function singleHunkPatch(fileDiff: FileDiff, hunkIndex: number): string | null {
  const hunk = fileDiff.hunks[hunkIndex];
  if (!hunk || fileDiff.preamble.length === 0) return null;
  return `${[...fileDiff.preamble, hunk.header, ...hunk.lines].join('\n')}\n`;
}
