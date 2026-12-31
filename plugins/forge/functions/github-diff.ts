export type DiffLineKind = 'context' | 'add' | 'delete' | 'hunk' | 'meta';

export interface DiffLine {
  kind: DiffLineKind;
  /** Line text without the leading +/−/space marker (hunk header verbatim). */
  text: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface DiffHunk {
  header: string;
  lines: DiffLine[];
}

export const HUNK_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/;

export interface SplitRow {
  left: DiffLine | null;
  right: DiffLine | null;
  /** Paired delete/add whose texts differ only in whitespace. */
  whitespaceOnly: boolean;
}

export interface DiffFileRef {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
}

export interface DiffTreeNode {
  name: string;
  path: string;
  file: DiffFileRef | null;
  children: DiffTreeNode[];
  additions: number;
  deletions: number;
}

export type ViewedState = 'VIEWED' | 'UNVIEWED' | 'DISMISSED';

export interface ViewedProgress {
  viewed: number;
  total: number;
  percent: number;
}
export { buildDiffTree } from '../../../packages/lib/src/github-diff';
export { filterWhitespaceOnly } from '../../../packages/lib/src/github-diff';
export { parsePatch } from '../../../packages/lib/src/github-diff';
export { splitRows } from '../../../packages/lib/src/github-diff';
export { viewedProgress } from '../../../packages/lib/src/github-diff';
