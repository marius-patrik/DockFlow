import type { EditorPad } from './footprint-editor-types';
import { round } from './round';

export const smdPad = (
  number: string,
  x: number,
  y: number,
  width: number,
  height: number,
  angle = 0,
): EditorPad => ({
  number,
  type: 'smd',
  shape: 'roundrect',
  x: round(x),
  y: round(y),
  angle,
  width: round(width),
  height: round(height),
  layers: ['F.Cu', 'F.Paste', 'F.Mask'],
  roundrectRatio: 0.25,
});
