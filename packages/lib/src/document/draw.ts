export const PEN_KINDS = ['ballpoint', 'pencil', 'highlighter', 'brush', 'markup'] as const;

export type PenKind = (typeof PEN_KINDS)[number];

export const INK_EFFECTS = ['none', 'glow', 'shadow', 'soft'] as const;

export type InkEffect = (typeof INK_EFFECTS)[number];

export const DRAWING_WRAPS = ['inline', 'square', 'tight', 'behind', 'front'] as const;

export type DrawingWrap = (typeof DRAWING_WRAPS)[number];

export const ERASER_MODES = ['stroke', 'point', 'segment'] as const;

export type EraserMode = (typeof ERASER_MODES)[number];

export interface InkPoint {
  /** mm from canvas top-left. */
  x: number;
  y: number;
  /** 0..1; mouse/touch report 0.5, stylus reports real pressure. */
  pressure: number;
  /** ms from stroke start (replay). */
  t: number;
}

export interface InkStroke {
  id: string;
  pen: PenKind;
  colour: string;
  widthMm: number;
  opacity: number;
  effect: InkEffect;
  points: InkPoint[];
}

export interface DocumentDrawing {
  widthCm: number;
  heightCm: number;
  strokes: InkStroke[];
  wrap: DrawingWrap;
  align: 'left' | 'centre' | 'right';
  rotation: number;
  /** Canvas fill; 'transparent' for ink-over-text annotation. */
  background: string;
  altText: string;
  /** Ink annotations over text (markup/highlighter layer). */
  annotation: boolean;
}

export interface PenDefinition {
  id: string;
  name: string;
  pen: PenKind;
  colour: string;
  widthMm: number;
  opacity: number;
}

export const BUILTIN_PENS: PenDefinition[] = [
  {
    id: 'ballpoint-black',
    name: 'Ballpoint',
    pen: 'ballpoint',
    colour: '#1a1a2e',
    widthMm: 0.5,
    opacity: 1,
  },
  {
    id: 'ballpoint-blue',
    name: 'Ballpoint blue',
    pen: 'ballpoint',
    colour: '#2456c8',
    widthMm: 0.5,
    opacity: 1,
  },
  { id: 'pencil', name: 'Pencil', pen: 'pencil', colour: '#4a4a4a', widthMm: 0.7, opacity: 0.85 },
  {
    id: 'highlighter-yellow',
    name: 'Highlighter',
    pen: 'highlighter',
    colour: '#ffe600',
    widthMm: 4,
    opacity: 0.45,
  },
  {
    id: 'highlighter-green',
    name: 'Highlighter green',
    pen: 'highlighter',
    colour: '#7dff8a',
    widthMm: 4,
    opacity: 0.45,
  },
  { id: 'brush', name: 'Brush', pen: 'brush', colour: '#222222', widthMm: 1.6, opacity: 1 },
  { id: 'brush-red', name: 'Brush red', pen: 'brush', colour: '#c0272d', widthMm: 1.6, opacity: 1 },
  {
    id: 'markup',
    name: 'Markup pen',
    pen: 'markup',
    colour: '#e81123',
    widthMm: 0.8,
    opacity: 0.9,
  },
];

export interface InkBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type InkShapeKind =
  'line' | 'rectangle' | 'oval' | 'triangle' | 'diamond' | 'pentagon' | 'curve';

export interface InkShapeResult {
  shape: InkShapeKind;
  bounds: InkBounds;
  /** Idealised outline points replacing the selected strokes. */
  points: { x: number; y: number }[];
}

export { addPen } from '@dockflow/lib/document/add-pen';
export { applyInkToShape } from '@dockflow/lib/document/apply-ink-to-shape';
export { defaultDocumentDrawing } from '@dockflow/lib/document/default-document-drawing';
export { drawingBoxStyle } from '@dockflow/lib/document/drawing-box-style';
export { drawingSvg } from '@dockflow/lib/document/drawing-svg';
export { eraseInk } from '@dockflow/lib/document/erase-ink';
export { formatInk } from '@dockflow/lib/document/format-ink';
export { lassoSelect } from '@dockflow/lib/document/lasso-select';
export { moveInk } from '@dockflow/lib/document/move-ink';
export { normalizeDocumentDrawing } from '@dockflow/lib/document/normalize-document-drawing';
export { normalizePenSet } from '@dockflow/lib/document/normalize-pen-set';
export { removePen } from '@dockflow/lib/document/remove-pen';
export { replayDurationMs } from '@dockflow/lib/document/replay-duration-ms';
export { replayStrokes } from '@dockflow/lib/document/replay-strokes';
export { snapToRuler } from '@dockflow/lib/document/snap-to-ruler';
export { strokeBounds } from '@dockflow/lib/document/stroke-bounds';
