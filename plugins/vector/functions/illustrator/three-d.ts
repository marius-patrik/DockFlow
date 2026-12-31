import type { LiveEffect, Vec } from './model';

export type ThreeDEffect = Extract<
  LiveEffect,
  { kind: '3d-extrude' | '3d-revolve' | '3d-inflate' | '3d-rotate' }
>;

export interface ThreeDFace {
  points: Vec[];
  /** 0..1 brightness multiplier for the base colour. */
  shade: number;
  role: 'front' | 'bevel' | 'side' | 'back' | 'surface';
  /** Painter depth: smaller paints first. */
  depth: number;
}

export const THREE_D_POSITION_PRESETS: Record<
  string,
  { rotationX: number; rotationY: number; rotationZ: number }
> = {
  front: { rotationX: 0, rotationY: 0, rotationZ: 0 },
  'off-axis-front': { rotationX: -18, rotationY: -26, rotationZ: 8 },
  'off-axis-left': { rotationX: 0, rotationY: 40, rotationZ: 0 },
  'off-axis-right': { rotationX: 0, rotationY: -40, rotationZ: 0 },
  'off-axis-top': { rotationX: 40, rotationY: 0, rotationZ: 0 },
  'off-axis-bottom': { rotationX: -40, rotationY: 0, rotationZ: 0 },
  isometric: { rotationX: -35.264, rotationY: -45, rotationZ: 0 },
  'isometric-left': { rotationX: -35.264, rotationY: 45, rotationZ: 0 },
  'isometric-top': { rotationX: 35.264, rotationY: -45, rotationZ: 0 },
  'isometric-bottom': { rotationX: 35.264, rotationY: 45, rotationZ: 0 },
};

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export { evaluateThreeD } from './evaluate-three-d';
export { shadeColor } from './shade-color';
export { threeDFrontBounds } from './three-d-front-bounds';
