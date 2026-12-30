/**
 * Path operations + transforms (.agents/plans/illustrator-editor.md slice 3,
 * parity §3/§6/§14). Pure shared client/server: the panel uses these for
 * latency, the server router wraps them as MCP tools, and Clipper2 (server)
 * owns boolean/offset geometry. Coordinates are points, y-down.
 */
import {
  type Anchor,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorNode,
} from './model';
import { transformLiveShape } from './shapes';

export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export type AlignMode = 'left' | 'centre-x' | 'right' | 'top' | 'centre-y' | 'bottom';

export interface TransformEachOptions {
  dx?: number | undefined;
  dy?: number | undefined;
  scaleX?: number | undefined; // percent, 100 = unchanged
  scaleY?: number | undefined;
  rotate?: number | undefined; // degrees
  reflectX?: boolean | undefined;
  reflectY?: boolean | undefined;
  random?: boolean | undefined;
  seed?: number | undefined;
}
