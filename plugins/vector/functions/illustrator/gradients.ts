import type { Vec } from './model';

export interface Rgba01 {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface GradientBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GradientAnnotator {
  start: Vec;
  end: Vec;
  stops: { index: number; point: Vec; color: string; offset: number }[];
  midpoints: { index: number; point: Vec; midpoint: number }[];
  focal?: Vec | undefined;
}

// --- Sampling at a document point ------------------------------------------
export interface GradientSampleContext {
  /** Stroke-local coordinates 0..1 for along/across stroke modes. */
  strokeU?: number | undefined;
  strokeV?: number | undefined;
}
export { createGradientMesh } from './create-gradient-mesh';
export { expandMesh } from './expand-mesh';
