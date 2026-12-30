import type { CadSketchEntity, CadSketchHost, CadSketchPoint } from '../cad-types';
import { profileEntities } from './profile-entities';
import { entityLength } from './sketch-geometry';

/** Total profile length, for panel readouts. */
function _profileLength(entities: CadSketchEntity[]): number {
  return profileEntities(entities).reduce((sum, e) => sum + entityLength(e), 0);
}

export type Vec3 = [number, number, number];

export interface SketchFrame {
  origin: Vec3;
  xAxis: Vec3;
  yAxis: Vec3;
  normal: Vec3;
  hostKind: CadSketchHost['kind'];
}

/** Right-handed base frames: x cross y = normal (kernel BASE_FRAMES). */
export const ORIGIN_FRAMES: Record<'XY' | 'XZ' | 'YZ', Omit<SketchFrame, 'origin' | 'hostKind'>> = {
  XY: { xAxis: [1, 0, 0], yAxis: [0, 1, 0], normal: [0, 0, 1] },
  XZ: { xAxis: [1, 0, 0], yAxis: [0, 0, -1], normal: [0, 1, 0] },
  YZ: { xAxis: [0, 1, 0], yAxis: [0, 0, 1], normal: [1, 0, 0] },
};

export type SketchLifecycleOp =
  | {
      op: 'create';
      id: string;
      name: string;
      host: CadSketchHost;
      componentId?: string | undefined;
    }
  | { op: 'rename'; sketchId: string; name: string }
  | { op: 'redefine-host'; sketchId: string; host: CadSketchHost }
  | {
      op: 'orientation';
      sketchId: string;
      flipNormal?: boolean | undefined;
      swapAxes?: boolean | undefined;
    }
  | { op: 'visibility'; sketchId: string; visible: boolean }
  | { op: 'auto-hide-consumed' };

/**
 * Single-stroke glyphs on a 4×6 grid (x right, y up), polylines
 * separated by ';', points 'x,y'. Diacritics fold to the base
 * letter; unknown characters render as a box.
 */
export const GLYPHS: Record<string, string> = {
  A: '0,0 2,6 4,0;1,2 3,2',
  B: '0,0 0,6 2.6,6 3.4,4.8 2.6,3.4 0,3.4;2.6,3.4 3.6,2 3,0 0,0',
  C: '4,5 2.8,6 1.2,6 0,4.6 0,1.4 1.2,0 2.8,0 4,1',
  D: '0,0 0,6 2.2,6 4,4.4 4,1.6 2.2,0 0,0',
  E: '4,6 0,6 0,0 4,0;0,3 3,3',
  F: '4,6 0,6 0,0;0,3 3,3',
  G: '4,5 2.8,6 1.2,6 0,4.6 0,1.4 1.2,0 3,0 4,1.4 4,2.6 2.4,2.6',
  H: '0,0 0,6;4,0 4,6;0,3 4,3',
  I: '1,6 3,6;2,6 2,0;1,0 3,0',
  J: '4,6 4,1.4 3,0 1,0 0,1.2',
  K: '0,0 0,6;4,6 0.4,2.8;1.2,3.6 4,0',
  L: '0,6 0,0 4,0',
  M: '0,0 0,6 2,3 4,6 4,0',
  N: '0,0 0,6 4,0 4,6',
  O: '1.2,0 0,1.4 0,4.6 1.2,6 2.8,6 4,4.6 4,1.4 2.8,0 1.2,0',
  P: '0,0 0,6 3,6 4,4.8 3,3.4 0,3.4',
  Q: '1.2,0 0,1.4 0,4.6 1.2,6 2.8,6 4,4.6 4,1.4 2.8,0 1.2,0;2.6,1.6 4.2,-0.4',
  R: '0,0 0,6 3,6 4,4.8 3,3.4 0,3.4;2.2,3.4 4,0',
  S: '4,5.2 2.8,6 1.2,6 0.2,4.8 1,3.4 3,2.6 3.8,1.2 2.8,0 1.2,0 0,0.8',
  T: '0,6 4,6;2,6 2,0',
  U: '0,6 0,1.4 1.2,0 2.8,0 4,1.4 4,6',
  V: '0,6 2,0 4,6',
  W: '0,6 1,0 2,3.6 3,0 4,6',
  X: '0,0 4,6;0,6 4,0',
  Y: '0,6 2,3.2 4,6;2,3.2 2,0',
  Z: '0,6 4,6 0,0 4,0',
  '0': '1.2,0 0.4,1.4 0.4,4.6 1.2,6 2.8,6 3.6,4.6 3.6,1.4 2.8,0 1.2,0;0.8,1 3.2,5',
  '1': '1,4.8 2.4,6 2.4,0;1,0 3.6,0',
  '2': '0.4,4.8 1.2,6 2.8,6 3.6,4.6 0.4,0 4,0',
  '3': '0.4,5.2 1.6,6 2.8,6 3.6,4.8 2.6,3.4 1.4,3.4;2.6,3.4 3.6,2 3,0 1.2,0 0.4,0.8',
  '4': '3,0 3,6 0,2 4,2',
  '5': '4,6 0.6,6 0.4,3.6 2.8,3.8 3.8,2.4 3,0 1.2,0 0.2,0.8',
  '6': '3.6,5 2.4,6 1.2,5.4 0.4,3 0.4,1.4 1.4,0 2.8,0 3.8,1.6 3,3.2 1.2,3.2 0.4,2.2',
  '7': '0,6 4,6 2,0',
  '8': '1.4,3.4 0.6,4.6 1.2,6 2.8,6 3.4,4.6 2.6,3.4 1.4,3.4 0.4,1.6 1.2,0 2.8,0 3.6,1.6 2.6,3.4',
  '9': '0.4,1 1.6,0 2.8,0.6 3.6,3 3.6,4.6 2.6,6 1.2,6 0.2,4.4 1,2.8 2.8,2.8 3.6,3.8',
  '.': '1.8,0 2.2,0',
  ',': '2.2,0.6 1.8,-0.6',
  '-': '0.6,3 3.4,3',
  '+': '2,1.4 2,4.6;0.6,3 3.4,3',
  '/': '0.6,0 3.4,6',
  '(': '3,6 1.6,4.6 1.6,1.4 3,0',
  ')': '1,6 2.4,4.6 2.4,1.4 1,0',
  ':': '2,4.4 2,4.8;2,1.2 2,1.6',
  "'": '2,6 1.8,4.8',
  '°': '1.4,5 2,5.8 2.6,5 2,4.2 1.4,5',
  ' ': '',
};

export const FALLBACK_GLYPH = '0,0 4,0 4,6 0,6 0,0';

/** Advance width per character, in grid units (glyph 4 + spacing 1.4). */
export const SKETCH_TEXT_ADVANCE = 5.4;

export interface ProjectedSketchGeometry {
  entities: CadSketchEntity[];
  points: CadSketchPoint[];
}
