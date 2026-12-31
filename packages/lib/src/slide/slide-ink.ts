/** Draw ink engine (slice 11, §4). Pure geometry over ink shapes:
 * simplify, erase, lasso, recognise, replay. Points are slide inches. */

export interface InkPoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  t: number;
}

export type InkTool = 'pen' | 'highlighter' | 'pencil';

export type DrawTool = InkTool | 'stroke-eraser' | 'point-eraser' | 'lasso' | 'ruler' | 'freeform';

export interface PenPreset {
  id: string;
  label: string;
  tool: InkTool;
  color: string;
  widthPt: number;
  opacity: number;
}

export const PEN_PRESETS: PenPreset[] = [
  {
    id: 'pen-black',
    label: 'Pen · black',
    tool: 'pen',
    color: '#111111',
    widthPt: 2.25,
    opacity: 1,
  },
  { id: 'pen-blue', label: 'Pen · blue', tool: 'pen', color: '#2563eb', widthPt: 2.25, opacity: 1 },
  { id: 'pen-red', label: 'Pen · red', tool: 'pen', color: '#dc2626', widthPt: 2.25, opacity: 1 },
  { id: 'pen-thick', label: 'Pen · thick', tool: 'pen', color: '#111111', widthPt: 6, opacity: 1 },
  { id: 'pencil', label: 'Pencil', tool: 'pencil', color: '#6b7280', widthPt: 1.5, opacity: 0.85 },
  {
    id: 'hl-yellow',
    label: 'Highlighter · yellow',
    tool: 'highlighter',
    color: '#facc15',
    widthPt: 14,
    opacity: 0.45,
  },
  {
    id: 'hl-green',
    label: 'Highlighter · green',
    tool: 'highlighter',
    color: '#4ade80',
    widthPt: 14,
    opacity: 0.45,
  },
  {
    id: 'hl-pink',
    label: 'Highlighter · pink',
    tool: 'highlighter',
    color: '#f9a8d4',
    widthPt: 14,
    opacity: 0.45,
  },
];

export const INK_WIDTHS_PT = [0.75, 1.5, 2.25, 3.5, 6, 10, 14, 24];

export type RecognisedShape = 'line' | 'rect' | 'ellipse' | 'triangle';
export { isInk } from '../../../packages/client/src/lib/is-ink';
export { recogniseInk } from '../../../packages/client/src/lib/recognise-ink';
export { resizeInk } from '../../../packages/client/src/lib/resize-ink';
export { inkToShape } from '../../document/functions/ink-to-shape';
