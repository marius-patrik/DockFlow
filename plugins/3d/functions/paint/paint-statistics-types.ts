import type { Vec3 } from '../scene-types';

export type VertexGroupOperator =
  'add' | 'remove' | 'rename' | 'duplicate' | 'setActive' | 'lock' | 'unlock';

export const VERTEX_GROUP_OPERATORS: VertexGroupOperator[] = [
  'add',
  'remove',
  'rename',
  'duplicate',
  'setActive',
  'lock',
  'unlock',
];

export interface PaintSample {
  vertex: number;
  color: Vec3;
  weights: Array<{ group: string; weight: number }>;
}

export interface PaintStatistics {
  vertexCount: number;
  paintedVertices: number;
  groupCount: number;
  activeGroup: string | null;
  groups: Array<{
    name: string;
    locked: boolean;
    weightedVertices: number;
    maxWeight: number;
    meanWeight: number;
  }>;
  paletteCount: number;
}
