import type { DimensionSpec, PerspectiveGrid } from './model';

export const PERSPECTIVE_PRESETS: Record<string, Partial<PerspectiveGrid>> = {
  'one-point': {
    type: 'one-point',
    vanishingLeft: { x: 400, y: 300 },
    vanishingRight: { x: 400, y: 300 },
    horizonY: 300,
  },
  'two-point': {
    type: 'two-point',
    vanishingLeft: { x: -400, y: 300 },
    vanishingRight: { x: 1200, y: 300 },
    horizonY: 300,
  },
  'three-point': {
    type: 'three-point',
    vanishingLeft: { x: -400, y: 300 },
    vanishingRight: { x: 1200, y: 300 },
    vanishingVertical: { x: 400, y: -900 },
    horizonY: 300,
  },
};

export interface Measurement {
  distance: number;
  dx: number;
  dy: number;
  angleDeg: number;
  width: number;
  height: number;
}

export const UNIT_TO_PT: Record<DimensionSpec['units'], number> = {
  pt: 1,
  px: 0.75,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
};
