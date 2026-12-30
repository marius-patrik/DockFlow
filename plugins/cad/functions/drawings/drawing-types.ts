import type { CadDrawing } from '../../cad-types';

export type Vec2 = [number, number];

export type Vec3 = [number, number, number];

export type DrawingPrimitive =
  | {
      kind: 'line';
      layer: string;
      a: Vec2;
      b: Vec2;
      dash?: string | undefined;
      widthMm?: number | undefined;
    }
  | {
      kind: 'polyline';
      layer: string;
      points: Vec2[];
      closed?: boolean;
      dash?: string;
      widthMm?: number | undefined;
    }
  | { kind: 'polygon'; layer: string; points: Vec2[]; fill: string; opacity?: number | undefined }
  | { kind: 'circle'; layer: string; centre: Vec2; radiusMm: number; dash?: string | undefined }
  | {
      kind: 'text';
      layer: string;
      at: Vec2;
      text: string;
      sizeMm: number;
      anchor?: 'start' | 'middle' | 'end';
      rotateDeg?: number;
    };

export interface DrawingBomRow {
  item: number;
  level: number;
  instanceId: string | null;
  definitionId: string;
  partNumber: string;
  description: string;
  material: string;
  quantity: number;
  massGrams: number | null;
}

export interface DrawingHoleRow {
  tag: string;
  featureId: string;
  xMm: number;
  yMm: number;
  diameterMm: number;
  depthMm: number | 'through';
  type: string;
  callout: string;
}

export interface DrawingBendRow {
  bend: number;
  edge: string;
  angleDeg: number;
  radiusMm: number;
  allowanceMm: number;
  deductionMm: number;
  direction: string;
}

export interface RenderedDrawingSheet {
  sheetId: string;
  name: string;
  widthMm: number;
  heightMm: number;
  primitives: DrawingPrimitive[];
}

export interface GeneratedDrawing {
  drawingId: string;
  name: string;
  standard: CadDrawing['standard'];
  modelHash: string;
  outOfDate: boolean;
  sheets: RenderedDrawingSheet[];
  bom: DrawingBomRow[];
  holes: DrawingHoleRow[];
  bends: DrawingBendRow[];
  warnings: string[];
  viewStats: Array<{ viewId: string; visibleEdges: number; hiddenEdges: number }>;
}

/** Sheet presets in mm (landscape width × height). */
export const DRAWING_SHEET_PRESETS: Record<string, { widthMm: number; heightMm: number }> = {
  A0: { widthMm: 1189, heightMm: 841 },
  A1: { widthMm: 841, heightMm: 594 },
  A2: { widthMm: 594, heightMm: 420 },
  A3: { widthMm: 420, heightMm: 297 },
  A4: { widthMm: 297, heightMm: 210 },
  'ANSI-A': { widthMm: 279.4, heightMm: 215.9 },
  'ANSI-B': { widthMm: 431.8, heightMm: 279.4 },
  'ANSI-C': { widthMm: 558.8, heightMm: 431.8 },
  'ANSI-D': { widthMm: 863.6, heightMm: 558.8 },
  'ANSI-E': { widthMm: 1117.6, heightMm: 863.6 },
};

export const DRAWING_GDT_SYMBOLS: Record<string, string> = {
  straightness: '⏤',
  flatness: '⏥',
  circularity: '○',
  cylindricity: '⌭',
  'profile-line': '⌒',
  'profile-surface': '⌓',
  angularity: '∠',
  perpendicularity: '⊥',
  parallelism: '∥',
  position: '⌖',
  concentricity: '◎',
  symmetry: '⌯',
  'circular-runout': '↗',
  'total-runout': '⇗',
};

export interface ViewBasis {
  u: Vec3;
  v: Vec3;
  w: Vec3;
}

export const ORIENTATION_NORMALS: Record<string, Vec3> = {
  front: [0, -1, 0],
  back: [0, 1, 0],
  top: [0, 0, 1],
  bottom: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  isometric: [1, -1, 1],
};

export interface Triangle {
  points: [Vec3, Vec3, Vec3];
  normal: Vec3;
}

export interface ProjectedPoint {
  xy: Vec2;
  depth: number;
  model: Vec3;
}

export interface DrawingEdge {
  a: ProjectedPoint;
  b: ProjectedPoint;
  cls: 'visible' | 'hidden' | 'tangent' | 'section' | 'centre' | 'sketch' | 'cosmetic';
}

// --- segment clipping in projected (model-mm) space -----------------------
export type Segment = { a: Vec2; b: Vec2; cls: DrawingEdge['cls'] };
