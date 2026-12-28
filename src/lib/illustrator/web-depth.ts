import { colorToRgba01, rgba01ToHex } from './appearance';
import { newId, nodeBounds, type SliceDef, type VectorDocument, type VectorNode } from './model';

/**
 * Web/export depth engine (parity §22 completion, slice 36): slice-tool
 * drag model + divide/options/auto-slices, Save-for-Web colour-table
 * editing, PDF link annotations, batch-export progress state machine.
 * Pure logic; rendering/zip stays server-side. Form follows function.
 */

export interface DragPoint {
  x: number;
  y: number;
}

const snap = (value: number, targets: number[], tolerance: number): number => {
  let best = value;
  let bestDistance = tolerance;
  for (const target of targets) {
    const distance = Math.abs(target - value);
    if (distance <= bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
};

/** Slice tool — any drag direction normalises; edges snap to guides and
 * artboard edges; sub-minimum drags are rejected (null), as Illustrator
 * discards accidental clicks. Numbering continues the document sequence. */
export function sliceFromDrag(
  doc: VectorDocument,
  from: DragPoint,
  to: DragPoint,
  options: { snapTolerance?: number; minSize?: number } = {},
): SliceDef | null {
  const tolerance = options.snapTolerance ?? 6;
  const minSize = options.minSize ?? 4;
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const xs = [
    board.x,
    board.x + board.width,
    ...doc.guides.filter((g) => g.orientation === 'vertical').map((g) => g.position),
  ];
  const ys = [
    board.y,
    board.y + board.height,
    ...doc.guides.filter((g) => g.orientation === 'horizontal').map((g) => g.position),
  ];
  const x1 = snap(Math.min(from.x, to.x), xs, tolerance);
  const x2 = snap(Math.max(from.x, to.x), xs, tolerance);
  const y1 = snap(Math.min(from.y, to.y), ys, tolerance);
  const y2 = snap(Math.max(from.y, to.y), ys, tolerance);
  if (x2 - x1 < minSize || y2 - y1 < minSize) return null;
  return {
    id: newId('slice'),
    name: `Slice ${doc.slices.length + 1}`,
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
    type: 'image',
  };
}

export function addSlice(doc: VectorDocument, slice: SliceDef): VectorDocument {
  return { ...doc, slices: [...doc.slices, slice] };
}

/** Slice Options dialog fields (name, URL, target, alt, background, type). */
export function setSliceOptions(
  doc: VectorDocument,
  sliceId: string,
  patch: Partial<Omit<SliceDef, 'id'>>,
): VectorDocument {
  return {
    ...doc,
    slices: doc.slices.map((slice) =>
      slice.id === sliceId
        ? {
            ...slice,
            ...patch,
            width: Math.max(1, patch.width ?? slice.width),
            height: Math.max(1, patch.height ?? slice.height),
          }
        : slice,
    ),
  };
}

/** Divide Slice: split into a rows×columns grid of equal slices. */
export function divideSlice(
  doc: VectorDocument,
  sliceId: string,
  rows: number,
  columns: number,
): VectorDocument {
  const target = doc.slices.find((s) => s.id === sliceId);
  if (!target) return doc;
  const r = Math.max(1, Math.min(64, Math.floor(rows)));
  const c = Math.max(1, Math.min(64, Math.floor(columns)));
  const pieces: SliceDef[] = [];
  for (let row = 0; row < r; row++) {
    for (let col = 0; col < c; col++) {
      pieces.push({
        ...target,
        id: newId('slice'),
        name: `${target.name} ${row + 1}-${col + 1}`,
        x: target.x + (target.width / c) * col,
        y: target.y + (target.height / r) * row,
        width: target.width / c,
        height: target.height / r,
      });
    }
  }
  return { ...doc, slices: doc.slices.flatMap((s) => (s.id === sliceId ? pieces : [s])) };
}

/** Auto slices: the artboard regions not covered by user slices, cut on
 * the user slices' edge lines (Illustrator auto-slice complement). */
export function autoSlices(doc: VectorDocument): SliceDef[] {
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const xs = [
    ...new Set([
      board.x,
      board.x + board.width,
      ...doc.slices.flatMap((s) => [s.x, s.x + s.width]),
    ]),
  ]
    .filter((x) => x >= board.x && x <= board.x + board.width)
    .sort((a, b) => a - b);
  const ys = [
    ...new Set([
      board.y,
      board.y + board.height,
      ...doc.slices.flatMap((s) => [s.y, s.y + s.height]),
    ]),
  ]
    .filter((y) => y >= board.y && y <= board.y + board.height)
    .sort((a, b) => a - b);
  const result: SliceDef[] = [];
  for (let row = 0; row < ys.length - 1; row++) {
    for (let col = 0; col < xs.length - 1; col++) {
      const cell = {
        x: xs[col] ?? board.x,
        y: ys[row] ?? board.y,
        width: (xs[col + 1] ?? board.x) - (xs[col] ?? board.x),
        height: (ys[row + 1] ?? board.y) - (ys[row] ?? board.y),
      };
      const covered = doc.slices.some(
        (s) =>
          cell.x >= s.x &&
          cell.y >= s.y &&
          cell.x + cell.width <= s.x + s.width &&
          cell.y + cell.height <= s.y + s.height,
      );
      if (!covered && cell.width > 0 && cell.height > 0) {
        result.push({
          id: newId('slice'),
          name: `Auto ${result.length + 1}`,
          ...cell,
          type: 'image',
        });
      }
    }
  }
  return result;
}

/* ---------- Save for Web colour table editing ---------- */

export interface ColourTableEntry {
  colour: string;
  locked: boolean;
  count: number;
}

export function colourTable(
  palette: string[],
  counts: Record<string, number> = {},
): ColourTableEntry[] {
  return [...new Set(palette.map((c) => c.toLowerCase()))].map((colour) => ({
    colour,
    locked: false,
    count: counts[colour] ?? 0,
  }));
}

export function setEntryLocked(
  table: ColourTableEntry[],
  colour: string,
  locked: boolean,
): ColourTableEntry[] {
  return table.map((e) => (e.colour === colour.toLowerCase() ? { ...e, locked } : e));
}

/** Edit a colour-table entry; locked entries refuse (Save for Web lock). */
export function editEntryColour(
  table: ColourTableEntry[],
  colour: string,
  next: string,
): { table: ColourTableEntry[]; applied: boolean } {
  const target = table.find((e) => e.colour === colour.toLowerCase());
  if (!target || target.locked) return { table, applied: false };
  const normalized = next.toLowerCase();
  return {
    table: table.map((e) => (e.colour === target.colour ? { ...e, colour: normalized } : e)),
    applied: true,
  };
}

export function addEntry(table: ColourTableEntry[], colour: string): ColourTableEntry[] {
  const normalized = colour.toLowerCase();
  if (table.some((e) => e.colour === normalized) || table.length >= 256) return table;
  return [...table, { colour: normalized, locked: true, count: 0 }];
}

export function deleteEntry(table: ColourTableEntry[], colour: string): ColourTableEntry[] {
  return table.filter((e) => e.colour !== colour.toLowerCase() || e.locked);
}

const hueOf = (colour: string): number => {
  const { r, g, b } = colorToRgba01(colour);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (((h * 60) % 360) + 360) % 360;
};

const luminanceOf = (colour: string): number => {
  const { r, g, b } = colorToRgba01(colour);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function sortColourTable(
  table: ColourTableEntry[],
  by: 'hue' | 'luminance' | 'popularity',
): ColourTableEntry[] {
  const key =
    by === 'hue'
      ? (e: ColourTableEntry) => hueOf(e.colour)
      : by === 'luminance'
        ? (e: ColourTableEntry) => luminanceOf(e.colour)
        : (e: ColourTableEntry) => -e.count;
  return [...table].sort((a, b) => key(a) - key(b));
}

/** Snap an entry to the web-safe cube (multiples of 51), lock-respecting. */
export function webSafeEntry(
  table: ColourTableEntry[],
  colour: string,
): { table: ColourTableEntry[]; applied: boolean } {
  const { r, g, b } = colorToRgba01(colour);
  const snapChannel = (v: number) => Math.round((v * 255) / 51) * 51;
  const snapped = rgba01ToHex({
    r: snapChannel(r) / 255,
    g: snapChannel(g) / 255,
    b: snapChannel(b) / 255,
    a: 1,
  });
  return editEntryColour(table, colour, snapped);
}

/** Remap document colours to the nearest table entry (locked included). */
export function remapToTable(colours: string[], table: ColourTableEntry[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const colour of colours) {
    const source = colorToRgba01(colour);
    let best = table[0]?.colour ?? colour.toLowerCase();
    let bestDistance = Infinity;
    for (const entry of table) {
      const candidate = colorToRgba01(entry.colour);
      const distance =
        (source.r - candidate.r) ** 2 +
        (source.g - candidate.g) ** 2 +
        (source.b - candidate.b) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = entry.colour;
      }
    }
    mapping[colour.toLowerCase()] = best;
  }
  return mapping;
}

/* ---------- PDF link annotations ---------- */

export interface PdfLinkAnnotation {
  url: string;
  /** PDF page coordinates (origin bottom-left): [x1, y1, x2, y2]. */
  rect: [number, number, number, number];
  source: 'object' | 'slice';
  name: string;
}

/** Hyperlinks on objects/text and slices become PDF /Link annotations,
 * flipped into PDF page space for the given artboard/page height. */
export function pdfLinkAnnotations(doc: VectorDocument, pageHeight?: number): PdfLinkAnnotation[] {
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const height = pageHeight ?? board.height;
  const flip = (
    x: number,
    y: number,
    width: number,
    h: number,
  ): [number, number, number, number] => [
    Math.round((x - board.x) * 100) / 100,
    Math.round((height - (y - board.y) - h) * 100) / 100,
    Math.round((x - board.x + width) * 100) / 100,
    Math.round((height - (y - board.y)) * 100) / 100,
  ];
  const annotations: PdfLinkAnnotation[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.hyperlink) {
        const b = nodeBounds(node);
        annotations.push({
          url: node.hyperlink,
          rect: flip(b.x, b.y, b.width, b.height),
          source: 'object',
          name: node.name,
        });
      }
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  for (const slice of doc.slices) {
    if (slice.url) {
      annotations.push({
        url: slice.url,
        rect: flip(slice.x, slice.y, slice.width, slice.height),
        source: 'slice',
        name: slice.name,
      });
    }
  }
  return annotations;
}

const pdfEscape = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** Serialise one annotation as a PDF dictionary (for the PDF writer). */
export function pdfLinkAnnotationDict(annotation: PdfLinkAnnotation): string {
  const rect = annotation.rect.map((n) => n.toFixed(2)).join(' ');
  return `<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] /A << /S /URI /URI (${pdfEscape(annotation.url)}) >> >>`;
}

/* ---------- Batch export progress ---------- */

export type BatchItemState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

export interface BatchItem {
  filename: string;
  bytes: number;
  state: BatchItemState;
  error?: string | undefined;
}

export interface BatchProgress {
  items: BatchItem[];
  done: number;
  total: number;
  percent: number;
  bytesDone: number;
  bytesTotal: number;
  finished: boolean;
  cancelled: boolean;
}

export function batchPlan(filenames: { filename: string; bytes?: number }[]): BatchItem[] {
  return filenames.map((f) => ({ filename: f.filename, bytes: f.bytes ?? 0, state: 'queued' }));
}

export function batchProgress(items: BatchItem[]): BatchProgress {
  const total = items.length;
  const done = items.filter((i) => i.state === 'done' || i.state === 'failed').length;
  const bytesTotal = items.reduce((sum, i) => sum + i.bytes, 0);
  const bytesDone = items.filter((i) => i.state === 'done').reduce((sum, i) => sum + i.bytes, 0);
  return {
    items,
    done,
    total,
    percent: total === 0 ? 100 : Math.round((done / total) * 100),
    bytesDone,
    bytesTotal,
    finished: items.every((i) => i.state !== 'queued' && i.state !== 'running'),
    cancelled: items.some((i) => i.state === 'cancelled'),
  };
}

/** Advance the batch: start next queued, or settle the running item. */
export function batchAdvance(
  items: BatchItem[],
  settle?: { ok: boolean; bytes?: number; error?: string },
): BatchItem[] {
  const runningIndex = items.findIndex((i) => i.state === 'running');
  if (runningIndex >= 0 && settle) {
    return items.map((item, index) =>
      index === runningIndex
        ? {
            ...item,
            state: settle.ok ? ('done' as const) : ('failed' as const),
            bytes: settle.bytes ?? item.bytes,
            ...(settle.error ? { error: settle.error } : {}),
          }
        : item,
    );
  }
  const nextIndex = items.findIndex((i) => i.state === 'queued');
  if (nextIndex < 0) return items;
  return items.map((item, index) =>
    index === nextIndex ? { ...item, state: 'running' as const } : item,
  );
}

export function batchCancel(items: BatchItem[]): BatchItem[] {
  return items.map((item) =>
    item.state === 'queued' || item.state === 'running'
      ? { ...item, state: 'cancelled' as const }
      : item,
  );
}
