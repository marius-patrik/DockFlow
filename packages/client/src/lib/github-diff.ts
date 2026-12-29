/**
 * Pure PR diff engine (Repository parity slice 20, .agents/notes/requirements/github.md
 * §5/§6): unified-patch parsing, split-row pairing, whitespace-only
 * change detection, file-tree building, and viewed-progress maths.
 * No DOM, no network — the panel renders what this returns and the
 * server procedures share the viewed-state vocabulary.
 */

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

const HUNK_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/;

/** Parse a GitHub `patch` string (hunks only, no file headers) into hunks. */
export function parsePatch(patch: string): DiffHunk[] {
  if (!patch.trim()) return [];
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;
  let oldLine = 0;
  let newLine = 0;
  for (const raw of patch.split('\n')) {
    const match = HUNK_RE.exec(raw);
    if (match) {
      oldLine = Number(match[1]);
      newLine = Number(match[3]);
      current = { header: raw, lines: [{ kind: 'hunk', text: raw, oldLine: null, newLine: null }] };
      hunks.push(current);
      continue;
    }
    if (!current) {
      current = { header: '', lines: [] };
      hunks.push(current);
    }
    if (raw.startsWith('\\')) {
      current.lines.push({ kind: 'meta', text: raw, oldLine: null, newLine: null });
    } else if (raw.startsWith('+')) {
      current.lines.push({ kind: 'add', text: raw.slice(1), oldLine: null, newLine: newLine++ });
    } else if (raw.startsWith('-')) {
      current.lines.push({
        kind: 'delete',
        text: raw.slice(1),
        oldLine: oldLine++,
        newLine: null,
      });
    } else {
      const text = raw.startsWith(' ') ? raw.slice(1) : raw;
      current.lines.push({ kind: 'context', text, oldLine: oldLine++, newLine: newLine++ });
    }
  }
  return hunks.filter((hunk) => hunk.lines.length > 0);
}

/** True when two lines differ only in whitespace (or not at all). */
export function isWhitespaceOnlyChange(before: string, after: string): boolean {
  return before.replace(/\s+/g, '') === after.replace(/\s+/g, '');
}

export interface SplitRow {
  left: DiffLine | null;
  right: DiffLine | null;
  /** Paired delete/add whose texts differ only in whitespace. */
  whitespaceOnly: boolean;
}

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

/** Build a directory tree over changed files, folders first, name-sorted. */
export function buildDiffTree(files: DiffFileRef[]): DiffTreeNode[] {
  const root: DiffTreeNode = {
    name: '',
    path: '',
    file: null,
    children: [],
    additions: 0,
    deletions: 0,
  };
  for (const file of files) {
    const parts = file.filename.split('/').filter(Boolean);
    let node = root;
    let path = '';
    parts.forEach((part, depth) => {
      path = path ? `${path}/${part}` : part;
      let child = node.children.find((entry) => entry.name === part);
      if (!child) {
        child = { name: part, path, file: null, children: [], additions: 0, deletions: 0 };
        node.children.push(child);
      }
      child.additions += file.additions;
      child.deletions += file.deletions;
      if (depth === parts.length - 1) child.file = file;
      node = child;
    });
  }
  const sort = (nodes: DiffTreeNode[]) => {
    nodes.sort((a, b) =>
      a.file && !b.file ? 1 : !a.file && b.file ? -1 : a.name.localeCompare(b.name),
    );
    for (const node of nodes) sort(node.children);
  };
  sort(root.children);
  return root.children;
}

export type ViewedState = 'VIEWED' | 'UNVIEWED' | 'DISMISSED';

export interface ViewedProgress {
  viewed: number;
  total: number;
  percent: number;
}

/** Viewed progress over the file list; DISMISSED counts as viewed. */
export function viewedProgress(
  filenames: string[],
  states: Record<string, ViewedState | undefined>,
): ViewedProgress {
  const viewed = filenames.filter(
    (name) => states[name] === 'VIEWED' || states[name] === 'DISMISSED',
  ).length;
  return {
    viewed,
    total: filenames.length,
    percent: filenames.length ? Math.round((viewed / filenames.length) * 100) : 100,
  };
}

/** Normalise a GraphQL viewerViewedState value; junk becomes UNVIEWED. */
export function normaliseViewedState(value: unknown): ViewedState {
  return value === 'VIEWED' || value === 'DISMISSED' ? value : 'UNVIEWED';
}

/** Copilot's assignable-actor login, as GitHub reports it. */
export function isCopilotLogin(login: string): boolean {
  return login.toLowerCase() === 'copilot' || login.toLowerCase() === 'copilot-swe-agent[bot]';
}
