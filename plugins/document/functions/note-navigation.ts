import type { TiptapNode } from '@dockflow/lib/document-types';
import {
  collectNotes,
  DEFAULT_NOTE_OPTIONS,
  foldText,
  type NoteEntry,
  type NoteKind,
  type NoteOptions,
} from './references';

/**
 * Next/previous footnote & endnote navigation and the notes-pane model
 * (Word parity §7 References: "Next footnote/endnote navigation; show
 * notes pane"). Pure engine over the Tiptap JSON document: entries are
 * derived from `footnoteReference` nodes in document order, each with
 * the child-index path of its reference so the editor can jump the
 * cursor to it. The pane/bar rendering consumes this model; it is not
 * part of this slice.
 * Contract: .agents/requirements/document-references.md.
 */

export type NoteFilter = 'any' | NoteKind;

export interface NoteNavEntry extends NoteEntry {
  /** 0-based order among all notes (both kinds) in document order. */
  ordinal: number;
  /** Child-index path from the document root to the reference node. */
  path: number[];
  /** Note text collapsed to one line, capped for pane rows. */
  preview: string;
  /** Text of the block holding the reference, collapsed and capped. */
  anchorText: string;
}

const PREVIEW_CAP = 120;
const ANCHOR_CAP = 160;

const collapse = (text: string, cap: number): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > cap ? `${flat.slice(0, cap - 1).trimEnd()}…` : flat;
};

const nodeText = (node: TiptapNode): string =>
  node.type === 'text' ? (node.text ?? '') : (node.content ?? []).map(nodeText).join('');

/**
 * Every note in document order with its jump path. Numbering/marks come
 * from `collectNotes`, so navigation always agrees with the rendered
 * references (start-at, format, custom marks).
 */
export function noteNavigationEntries(
  doc: TiptapNode,
  options: NoteOptions = DEFAULT_NOTE_OPTIONS,
): NoteNavEntry[] {
  const notes = collectNotes(doc, options);
  const spots: Array<{ path: number[]; anchorText: string }> = [];
  const walk = (node: TiptapNode, path: number[], anchor: TiptapNode): void => {
    if (node.type === 'footnoteReference') {
      spots.push({ path, anchorText: collapse(nodeText(anchor), ANCHOR_CAP) });
    }
    (node.content ?? []).forEach((child, i) => {
      // The anchor is the nearest ancestor block that carries text of
      // its own (paragraph/heading/cell), so pane rows show context.
      const nextAnchor = child.type === 'paragraph' || child.type === 'heading' ? child : anchor;
      walk(child, [...path, i], nextAnchor);
    });
  };
  walk(doc, [], doc);
  return notes.map((note, ordinal) => ({
    ...note,
    ordinal,
    path: spots[ordinal]?.path ?? [],
    preview: collapse(note.text, PREVIEW_CAP),
    anchorText: spots[ordinal]?.anchorText ?? '',
  }));
}

/** Lexicographic path order: negative when `a` sits before `b`. */
export function compareNotePaths(a: readonly number[], b: readonly number[]): number {
  const shared = Math.min(a.length, b.length);
  for (let i = 0; i < shared; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

export interface NoteStepRequest {
  direction: 'next' | 'previous';
  /** Restrict stepping to one kind; default steps over both. */
  kind?: NoteFilter;
  /** Cycle past the last/first note instead of stopping; default off. */
  wrap?: boolean;
  /** Step from the note with this id (the note itself is excluded). */
  fromId?: string;
  /**
   * Step from a cursor position: next finds the first reference after
   * the path, previous the last one before it. A cursor exactly on a
   * reference steps past it, matching Word's Next Footnote.
   */
  fromPath?: readonly number[];
}

export type NoteStepResult =
  | { status: 'found'; note: NoteNavEntry; wrapped: boolean; total: number }
  | {
      status: 'none';
      reason: 'no-notes' | 'no-matching-notes' | 'at-end' | 'at-start';
      total: number;
    }
  | {
      status: 'refused';
      reason: 'unknown-note-id' | 'duplicate-note-id' | 'invalid-path';
      detail: string;
    };

const validPath = (path: readonly number[]): boolean =>
  path.every((step) => Number.isInteger(step) && step >= 0);

/**
 * One Next/Previous step. With no `fromId`/`fromPath`, next starts at
 * the first note and previous at the last. Unknown or duplicated ids
 * and malformed paths refuse by name instead of guessing a position.
 */
export function stepNote(
  doc: TiptapNode,
  request: NoteStepRequest,
  options: NoteOptions = DEFAULT_NOTE_OPTIONS,
): NoteStepResult {
  const entries = noteNavigationEntries(doc, options);
  if (entries.length === 0) return { status: 'none', reason: 'no-notes', total: 0 };
  const kind = request.kind ?? 'any';
  const pool = kind === 'any' ? entries : entries.filter((entry) => entry.kind === kind);
  if (pool.length === 0) return { status: 'none', reason: 'no-matching-notes', total: 0 };

  let cursor: readonly number[] | null = null;
  if (request.fromId !== undefined) {
    const matches = entries.filter((entry) => entry.id === request.fromId);
    if (matches.length === 0) {
      return {
        status: 'refused',
        reason: 'unknown-note-id',
        detail: `no footnote/endnote with id "${request.fromId}"`,
      };
    }
    if (matches.length > 1) {
      return {
        status: 'refused',
        reason: 'duplicate-note-id',
        detail: `${matches.length} notes share id "${request.fromId}"; step by path instead`,
      };
    }
    cursor = matches[0]?.path ?? null;
  } else if (request.fromPath !== undefined) {
    if (!validPath(request.fromPath)) {
      return {
        status: 'refused',
        reason: 'invalid-path',
        detail: `path steps must be non-negative integers, got [${request.fromPath.join(', ')}]`,
      };
    }
    cursor = request.fromPath;
  }

  const next = request.direction === 'next';
  const beyond =
    cursor === null
      ? pool
      : pool.filter((entry) =>
          next
            ? compareNotePaths(entry.path, cursor) > 0
            : compareNotePaths(entry.path, cursor) < 0,
        );
  const hit = next ? beyond[0] : beyond[beyond.length - 1];
  if (hit) return { status: 'found', note: hit, wrapped: false, total: pool.length };
  if (request.wrap && cursor !== null) {
    const wrappedHit = next ? pool[0] : pool[pool.length - 1];
    if (wrappedHit) {
      return { status: 'found', note: wrappedHit, wrapped: true, total: pool.length };
    }
  }
  return {
    status: 'none',
    reason: next ? 'at-end' : 'at-start',
    total: pool.length,
  };
}

export interface NotesPaneRequest {
  kind?: NoteFilter;
  /** Diacritics-insensitive search over mark, note text and anchor. */
  query?: string;
  selectedId?: string;
}

export type NotesPaneResult =
  | {
      status: 'ok';
      rows: NoteNavEntry[];
      counts: { footnote: number; endnote: number; total: number; shown: number };
      selected: NoteNavEntry | null;
      /** Selected note exists but the kind/query filter hides it. */
      selectedFilteredOut: boolean;
    }
  | {
      status: 'refused';
      reason: 'unknown-note-id' | 'duplicate-note-id';
      detail: string;
    };

/** Notes-pane rows + counts for a kind filter and search query. */
export function notesPane(
  doc: TiptapNode,
  request: NotesPaneRequest = {},
  options: NoteOptions = DEFAULT_NOTE_OPTIONS,
): NotesPaneResult {
  const entries = noteNavigationEntries(doc, options);
  let selected: NoteNavEntry | null = null;
  if (request.selectedId !== undefined) {
    const matches = entries.filter((entry) => entry.id === request.selectedId);
    if (matches.length === 0) {
      return {
        status: 'refused',
        reason: 'unknown-note-id',
        detail: `no footnote/endnote with id "${request.selectedId}"`,
      };
    }
    if (matches.length > 1) {
      return {
        status: 'refused',
        reason: 'duplicate-note-id',
        detail: `${matches.length} notes share id "${request.selectedId}"`,
      };
    }
    selected = matches[0] ?? null;
  }
  const kind = request.kind ?? 'any';
  const query = foldText((request.query ?? '').trim());
  const rows = entries.filter((entry) => {
    if (kind !== 'any' && entry.kind !== kind) return false;
    if (!query) return true;
    return foldText(`${entry.mark} ${entry.text} ${entry.anchorText}`).includes(query);
  });
  return {
    status: 'ok',
    rows,
    counts: {
      footnote: entries.filter((entry) => entry.kind === 'footnote').length,
      endnote: entries.filter((entry) => entry.kind === 'endnote').length,
      total: entries.length,
      shown: rows.length,
    },
    selected: selected && rows.some((row) => row.ordinal === selected.ordinal) ? selected : null,
    selectedFilteredOut: selected !== null && !rows.some((row) => row.ordinal === selected.ordinal),
  };
}
