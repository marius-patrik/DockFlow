/**
 * Unified-diff hunk splitting for per-hunk review (.agents/requirements/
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
