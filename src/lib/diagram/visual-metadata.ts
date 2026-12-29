import type { DiagramComment, EdgeLine, EdgeRouting, ShapeKind } from './types';

export const METADATA_PREFIX = '%% dockflow:visual ';

export interface VisualMetadata {
  v: 1;
  /** id -> [x, y, width, height] */
  n?: Record<string, [number, number, number, number]>;
  /** id -> shape override (actor/note and friends Mermaid cannot express) */
  s?: Record<string, ShapeKind>;
  /** id -> font size */
  f?: Record<string, number>;
  /** Per-edge (by index) [routing, line, sourceHandle, targetHandle] */
  e?: Array<[EdgeRouting, EdgeLine, string | null, string | null]>;
  /** Review comments (whole-diagram or node-anchored). */
  c?: DiagramComment[];
}
