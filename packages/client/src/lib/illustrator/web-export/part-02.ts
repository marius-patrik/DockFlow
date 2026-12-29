import { newId, nodeBounds, type SliceDef, type VectorDocument, type VectorNode } from '../model';
import type { SliceDragOptions } from './part-01';

/**
 * Canvas Slice tool geometry: a drag (any direction) becomes a slice.
 * Sub-2px drags are clicks and produce no slice (Illustrator behaviour:
 * a click with the Slice tool does nothing). Edges snap to whole
 * pixels by default so exported slice images tile without seams.
 */
export function sliceFromDrag(
  doc: VectorDocument,
  start: { x: number; y: number },
  end: { x: number; y: number },
  options: SliceDragOptions = {},
): SliceDef | null {
  let dx = end.x - start.x;
  let dy = end.y - start.y;
  if (options.square) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * side;
    dy = Math.sign(dy || 1) * side;
  }
  let x = options.fromCentre ? start.x - Math.abs(dx) : Math.min(start.x, start.x + dx);
  let y = options.fromCentre ? start.y - Math.abs(dy) : Math.min(start.y, start.y + dy);
  let width = options.fromCentre ? Math.abs(dx) * 2 : Math.abs(dx);
  let height = options.fromCentre ? Math.abs(dy) * 2 : Math.abs(dy);
  if (options.snapToPixel !== false) {
    const x2 = Math.round(x + width);
    const y2 = Math.round(y + height);
    x = Math.round(x);
    y = Math.round(y);
    width = x2 - x;
    height = y2 - y;
  }
  if (width < 2 || height < 2) return null;
  return {
    id: newId('slice'),
    name: options.name || `Slice ${doc.slices.length + 1}`,
    x,
    y,
    width,
    height,
    type: options.type ?? 'image',
  };
}

/** Apply a Slice-tool drag to the document (no-op on a click). */
export function addSliceFromDrag(
  doc: VectorDocument,
  start: { x: number; y: number },
  end: { x: number; y: number },
  options: SliceDragOptions = {},
): { document: VectorDocument; slice: SliceDef | null } {
  const slice = sliceFromDrag(doc, start, end, options);
  if (!slice) return { document: doc, slice: null };
  return { document: { ...doc, slices: [...doc.slices, slice] }, slice };
}

/** Slice Options editing: name/URL/target/alt/background/type + geometry. */
export function updateSliceOptions(
  doc: VectorDocument,
  sliceId: string,
  patch: Partial<Omit<SliceDef, 'id'>>,
): VectorDocument {
  return {
    ...doc,
    slices: doc.slices.map((slice) => {
      if (slice.id !== sliceId) return slice;
      const next = { ...slice, ...patch, id: slice.id };
      next.width = Math.max(1, Math.round(next.width));
      next.height = Math.max(1, Math.round(next.height));
      next.x = Math.round(next.x);
      next.y = Math.round(next.y);
      if (!next.name.trim()) next.name = slice.name;
      return next;
    }),
  };
}

/** Normalise a user-typed colour-table entry to #rrggbb, or null. */
export function normalizeHexColour(value: string): string | null {
  const text = value.trim().toLowerCase();
  const short = /^#?([0-9a-f]{3})$/.exec(text);
  if (short) {
    const [r = '0', g = '0', b = '0'] = short[1] ?? '';
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const full = /^#?([0-9a-f]{6})$/.exec(text);
  return full ? `#${full[1]}` : null;
}

export interface ColourTableResult {
  palette: string[];
  mapping: Record<string, string>;
  applied: { from: string; to: string }[];
  ignored: { from: string; to: string; reason: 'invalid' | 'locked' | 'unknown' }[];
}

/**
 * Save for Web colour-table editing: user edits (palette colour → new
 * colour) applied over the quantised mapping. Locked entries refuse
 * edits (Illustrator lock), invalid hex is reported, never applied.
 */
export function applyColourTableEdits(
  palette: string[],
  mapping: Record<string, string>,
  edits: Record<string, string>,
  locked: string[] = [],
): ColourTableResult {
  const lockedSet = new Set(locked.map((c) => c.toLowerCase()));
  const nextMapping = { ...mapping };
  const applied: ColourTableResult['applied'] = [];
  const ignored: ColourTableResult['ignored'] = [];
  const paletteSet = new Set(palette.map((c) => c.toLowerCase()));
  for (const [rawFrom, rawTo] of Object.entries(edits)) {
    const from = normalizeHexColour(rawFrom);
    const to = normalizeHexColour(rawTo);
    if (!from || !to) {
      ignored.push({ from: rawFrom, to: rawTo, reason: 'invalid' });
      continue;
    }
    if (lockedSet.has(from)) {
      ignored.push({ from, to, reason: 'locked' });
      continue;
    }
    if (
      !paletteSet.has(from) &&
      !Object.values(nextMapping).some((v) => v.toLowerCase() === from)
    ) {
      ignored.push({ from, to, reason: 'unknown' });
      continue;
    }
    for (const key of Object.keys(nextMapping)) {
      if (nextMapping[key]?.toLowerCase() === from) nextMapping[key] = to;
    }
    applied.push({ from, to });
  }
  const nextPalette = palette.map((colour) => {
    const hit = applied.find((a) => a.from === colour.toLowerCase());
    return hit ? hit.to : colour.toLowerCase();
  });
  return { palette: [...new Set(nextPalette)], mapping: nextMapping, applied, ignored };
}

export interface ColourTableRow {
  colour: string;
  editedTo: string | null;
  locked: boolean;
  /** Document colours quantised onto this entry. */
  sources: number;
}

/** Rows for the colour-table editor UI (swatch, edit, lock, usage). */
export function colourTableRows(
  palette: string[],
  mapping: Record<string, string>,
  edits: Record<string, string> = {},
  locked: string[] = [],
): ColourTableRow[] {
  const lockedSet = new Set(locked.map((c) => c.toLowerCase()));
  return palette.map((colour) => {
    const key = colour.toLowerCase();
    const edited = Object.entries(edits).find(([from]) => normalizeHexColour(from) === key);
    return {
      colour: key,
      editedTo: edited ? normalizeHexColour(edited[1]) : null,
      locked: lockedSet.has(key),
      sources: Object.values(mapping).filter((v) => v.toLowerCase() === key).length,
    };
  });
}

export interface HyperlinkTarget {
  kind: 'object' | 'slice';
  id: string;
  name: string;
  url: string;
  altText: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Every hyperlink in the document with its bounds: objects (Attributes
 * panel) + slices with URLs. One source for SVG <a>, image maps and
 * PDF link annotations, so all three exports agree.
 */
export function hyperlinkTargets(doc: VectorDocument): HyperlinkTarget[] {
  const targets: HyperlinkTarget[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.hyperlink?.trim() && node.visible) {
        const b = nodeBounds(node);
        targets.push({
          kind: 'object',
          id: node.id,
          name: node.name,
          url: node.hyperlink.trim(),
          altText: node.altText ?? node.name,
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
        });
      }
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  for (const slice of doc.slices) {
    if (!slice.url?.trim()) continue;
    targets.push({
      kind: 'slice',
      id: slice.id,
      name: slice.name,
      url: slice.url.trim(),
      altText: slice.altText ?? slice.name,
      x: slice.x,
      y: slice.y,
      width: slice.width,
      height: slice.height,
    });
  }
  return targets;
}

/** Hyperlink targets intersecting one artboard, clipped to it (PDF page). */
export function hyperlinkTargetsForBoard(
  doc: VectorDocument,
  board: { x: number; y: number; width: number; height: number },
): HyperlinkTarget[] {
  return hyperlinkTargets(doc)
    .map((target) => {
      const x = Math.max(target.x, board.x);
      const y = Math.max(target.y, board.y);
      const width = Math.min(target.x + target.width, board.x + board.width) - x;
      const height = Math.min(target.y + target.height, board.y + board.height) - y;
      return { ...target, x, y, width, height };
    })
    .filter((target) => target.width > 0 && target.height > 0);
}

export type BatchExportPhase =
  'queued' | 'rendering' | 'archiving' | 'done' | 'failed' | 'cancelled';

export interface BatchExportProgress {
  phase: BatchExportPhase;
  total: number;
  completed: number;
  currentFile: string | null;
  files: { filename: string; bytes: number }[];
  totalBytes: number;
  /** 0..100, archiving counts as the final step. */
  percent: number;
  error: string | null;
}

export function createBatchProgress(total: number): BatchExportProgress {
  return {
    phase: total > 0 ? 'queued' : 'done',
    total,
    completed: 0,
    currentFile: null,
    files: [],
    totalBytes: 0,
    percent: total > 0 ? 0 : 100,
    error: null,
  };
}

/** Pure progress reducer shared by the server job + panel readout. */
export function advanceBatchProgress(
  state: BatchExportProgress,
  event:
    | { type: 'start-file'; filename: string }
    | { type: 'finish-file'; filename: string; bytes: number }
    | { type: 'archiving' }
    | { type: 'done' }
    | { type: 'failed'; error: string }
    | { type: 'cancelled' },
): BatchExportProgress {
  if (state.phase === 'done' || state.phase === 'failed' || state.phase === 'cancelled') {
    return state;
  }
  switch (event.type) {
    case 'start-file':
      return { ...state, phase: 'rendering', currentFile: event.filename };
    case 'finish-file': {
      const completed = Math.min(state.total, state.completed + 1);
      return {
        ...state,
        phase: 'rendering',
        completed,
        currentFile: null,
        files: [...state.files, { filename: event.filename, bytes: event.bytes }],
        totalBytes: state.totalBytes + event.bytes,
        // Reserve the last 5% for archiving so 100% means downloadable.
        percent: state.total > 0 ? Math.round((completed / state.total) * 95) : 95,
      };
    }
    case 'archiving':
      return {
        ...state,
        phase: 'archiving',
        currentFile: null,
        percent: Math.max(state.percent, 95),
      };
    case 'done':
      return { ...state, phase: 'done', currentFile: null, percent: 100 };
    case 'failed':
      return { ...state, phase: 'failed', currentFile: null, error: event.error };
    case 'cancelled':
      return { ...state, phase: 'cancelled', currentFile: null };
  }
}
