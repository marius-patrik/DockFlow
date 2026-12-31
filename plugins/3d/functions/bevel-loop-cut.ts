export type Edge = [number, number];

export interface BevelOptions {
  width: number;
  segments?: number;
  profile?: number;
  clampOverlap?: boolean;
}

export interface LoopCutOptions {
  cuts?: number;
  /** Position of a single cut along the ring edges, 0..1 (slide). */
  factor?: number;
  /** 0..1: blend cut vertices toward the average of their neighbours
   * along the cut loop, smoothing the loop on curved surfaces. */
  smoothness?: number;
  /** Keep a constant distance from the adjacent loop (measured along
   * each ring edge from the seed side) instead of a constant
   * fraction, so the cut loop parallels the neighbouring loop. */
  even?: boolean;
  /** With `even`, measure the constant distance from the far side. */
  flipped?: boolean;
}
