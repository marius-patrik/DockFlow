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
