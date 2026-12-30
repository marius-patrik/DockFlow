import type { LivePaintGapSize, Paint, Vec } from './model';

export const LIVE_PAINT_GAPS: Record<Exclude<LivePaintGapSize, 'custom'>, number> = {
  small: 3,
  medium: 6,
  large: 12,
};

export interface ComputedFace {
  rings: Vec[][];
  /** Index of the topmost operand covering the face. */
  operand: number;
  area: number;
}

export interface ShapeBuilderOptions {
  mode?: 'merge' | 'delete' | undefined;
  /** Fill for the merged region; absent keeps the topmost touched face's. */
  fill?: Paint | undefined;
  /** Faces separated by at most this gap merge together (gap detection). */
  gap?: number | undefined;
}
