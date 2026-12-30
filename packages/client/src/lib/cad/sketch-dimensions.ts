import type { CadConstraint, CadPointRef } from '../cad-types';

export type SketchPoint = [number, number];

export type DimensionKind =
  | 'distance'
  | 'distanceX'
  | 'distanceY'
  | 'length'
  | 'radius'
  | 'diameter'
  | 'angle'
  | 'pointLineDistance';

const _DIMENSION_KINDS: DimensionKind[] = [
  'distance',
  'distanceX',
  'distanceY',
  'length',
  'radius',
  'diameter',
  'angle',
  'pointLineDistance',
];

export interface DimensionFormatOptions {
  /** Decimal places, 0–6 (default 2). */
  precision?: number | undefined;
  /** Keep trailing zeros at full precision (default false: trim). */
  trailingZeros?: boolean | undefined;
  unit?: 'mm' | 'cm' | 'm' | 'in' | undefined;
  /** Append the unit suffix (default true for non-mm, false for mm). */
  showUnit?: boolean | undefined;
}

export const UNIT_DIVISOR = { mm: 1, cm: 10, m: 1000, in: 25.4 } as const;

export interface MeasuredDimension {
  id: string;
  kind: DimensionKind;
  /** Driving value stored on the constraint. */
  value: number;
  /** Live geometry measurement. */
  measured: number;
  driven: boolean;
  /** |measured − value| within tolerance. */
  satisfied: boolean;
  formatted: string;
  entities: number[];
}

export interface OrdinateDimension {
  entity: number;
  point: CadPointRef['point'];
  axis: 'x' | 'y';
  /** Signed distance from the datum along the axis. */
  value: number;
  formatted: string;
  /** Leader: from the measured point out to the ordinate line. */
  leader: [SketchPoint, SketchPoint];
  textAnchor: SketchPoint;
}

export interface DimensionPlacement {
  id: string;
  kind: DimensionKind;
  /** Dimension line endpoints (offset from the anchors). */
  line: [SketchPoint, SketchPoint];
  /** Extension lines from each anchor to the dimension line. */
  extensions: Array<[SketchPoint, SketchPoint]>;
  textAnchor: SketchPoint;
  /** Text rotation in degrees (aligned) or 0 (horizontal). */
  textAngleDeg: number;
  leaderOrientation: 'aligned' | 'horizontal' | 'radial';
}

/** Glyph symbol per constraint kind (Fusion-style sketch glyphs). */
export const CONSTRAINT_GLYPHS: Record<CadConstraint['kind'], string> = {
  coincident: '●',
  pointOnObject: '◉',
  collinear: '≡',
  concentric: '◎',
  midpoint: '△',
  tangent: '⌒',
  equal: '=',
  parallel: '∥',
  perpendicular: '⊥',
  horizontal: '—',
  vertical: '|',
  fix: '🔒',
  symmetry: '⇋',
  distance: '↔',
  distanceX: '⇔',
  distanceY: '⇕',
  length: '↔',
  radius: 'R',
  diameter: '⌀',
  angle: '∠',
  pointLineDistance: '↕',
};

export interface ConstraintGlyph {
  id: string;
  kind: CadConstraint['kind'];
  glyph: string;
  position: SketchPoint;
  /** Entities highlighted when the glyph is hovered. */
  highlightEntities: number[];
}

export interface InferredConstraint {
  constraint: CadConstraint;
  confidence: number;
  reason: string;
}
