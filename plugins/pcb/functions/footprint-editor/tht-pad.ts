import type { EditorPad, PadShape } from './footprint-editor-types';
import { round } from './round';

export const thtPad = (
  number: string,
  x: number,
  y: number,
  size: number,
  drill: number,
  shape: PadShape = 'circle',
): EditorPad => ({
  number,
  type: 'thru_hole',
  shape,
  x: round(x),
  y: round(y),
  angle: 0,
  width: round(size),
  height: round(size),
  drill: round(drill),
  layers: ['*.Cu', '*.Mask'],
});
