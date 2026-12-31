import type { Vec2 } from '../scene-types';

export type UvUnwrapMethod =
  | 'unwrap'
  | 'smart'
  | 'cube'
  | 'cylinder'
  | 'sphere'
  | 'projectView'
  | 'lightmap'
  | 'followActiveQuads'
  | 'reset';

export interface UvUnwrapOptions {
  /** Smart project / seam-from-sharp angle limit, degrees. */
  angleLimitDeg?: number | undefined;
  /** Island packing margin in UV units. */
  margin?: number | undefined;
  /** Pack islands into 0..1 after unwrapping (default true). */
  pack?: boolean | undefined;
  /** Allow 90° rotation while packing. */
  rotatePack?: boolean | undefined;
  /** Project-from-view axis: 0=x, 1=y, 2=z (default z). */
  viewAxis?: 0 | 1 | 2 | undefined;
  /** Follow-active-quads seed face. */
  activeFace?: number | undefined;
  /** UDIM tile number (1001 = origin tile) for packing offset. */
  udimTile?: number | undefined;
}

export type UvMapOperator =
  'add' | 'remove' | 'rename' | 'duplicate' | 'setActive' | 'setRender' | 'copyToActive';

export type UvSeamOperator = 'mark' | 'clear' | 'clearAll' | 'fromSharp' | 'fromUvIslands';

export type UvEditOperator =
  | 'pack'
  | 'averageIslandScale'
  | 'minimizeStretch'
  | 'alignX'
  | 'alignY'
  | 'alignAuto'
  | 'weld'
  | 'stitch'
  | 'mirrorX'
  | 'mirrorY'
  | 'rotate90'
  | 'flipX'
  | 'flipY'
  | 'sortIslands'
  | 'snapPixels'
  | 'snapGrid'
  | 'pinAll'
  | 'unpinAll'
  | 'transform';

export interface UvEditOptions {
  margin?: number | undefined;
  rotatePack?: boolean | undefined;
  udimTile?: number | undefined;
  iterations?: number | undefined;
  /** Minimize-stretch blend 0..1 (default 0.5). */
  blend?: number | undefined;
  /** Weld distance in UV units. */
  distance?: number | undefined;
  /** Snap-pixels texture resolution. */
  resolution?: number | undefined;
  /** Snap-grid step in UV units. */
  step?: number | undefined;
  /** Restrict island operators to one island index. */
  island?: number | undefined;
  /** Transform operator deltas (island or whole map). */
  move?: Vec2 | undefined;
  rotateDeg?: number | undefined;
  scale?: Vec2 | undefined;
}

export const EPS = 1e-9;

/** Face adjacency: for each face, neighbours across each edge with
 * the shared vertex pair. */
export interface FaceNeighbour {
  face: number;
  a: number;
  b: number;
}
