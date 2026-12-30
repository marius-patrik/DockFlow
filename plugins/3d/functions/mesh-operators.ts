import type { Vec3 } from './scene-types';

export { faceNormal } from './face-normal';
export { meshEdges } from './mesh-edges';

export type MeshOperator =
  | { type: 'extrudeFaces'; faceIndices: number[]; distance: number; individual?: boolean }
  | { type: 'insetFaces'; faceIndices: number[]; thickness: number }
  | { type: 'subdivide'; faceIndices?: number[] }
  | { type: 'pokeFaces'; faceIndices: number[] }
  | { type: 'triangulate'; faceIndices?: number[] }
  | { type: 'bridgeFaces'; faceA: number; faceB: number }
  | { type: 'deleteFaces'; faceIndices: number[] }
  | { type: 'deleteVertices'; vertexIndices: number[] }
  | { type: 'flipNormals'; faceIndices?: number[] }
  | { type: 'recalculateNormals' }
  | { type: 'mergeByDistance'; threshold: number }
  | {
      type: 'transformVertices';
      vertexIndices: number[];
      translation: Vec3;
      proportionalRadius?: number;
      falloff?: 'smooth' | 'linear' | 'constant' | 'sharp';
    }
  | { type: 'smoothVertices'; vertexIndices?: number[]; factor: number; repeat: number }
  | { type: 'mirror'; axis: 0 | 1 | 2; mergeThreshold?: number }
  | { type: 'shadeSmooth'; smooth: boolean }
  | {
      type: 'bevelEdges';
      edges: Array<[number, number]>;
      width: number;
      segments?: number;
      profile?: number;
      clampOverlap?: boolean;
    }
  | {
      type: 'loopCut';
      edge: [number, number];
      cuts?: number;
      factor?: number;
      smoothness?: number;
      even?: boolean;
      flipped?: boolean;
    }
  | {
      type: 'bevelVertices';
      vertexIndices: number[];
      width: number;
      segments?: number;
      profile?: number;
      clampOverlap?: boolean;
    }
  | {
      type: 'knifeCut';
      points: Vec3[];
      viewDirection?: Vec3;
      cutThrough?: boolean;
      snap?: 'none' | 'vertex' | 'midpoint';
      snapDistance?: number;
      angleSnapDegrees?: number;
      axis?: 0 | 1 | 2 | null;
    }
  | {
      type: 'bisect';
      point: Vec3;
      normal: Vec3;
      fill?: boolean | undefined;
      clearInner?: boolean;
      clearOuter?: boolean;
    };

export interface MeshStatistics {
  vertices: number;
  edges: number;
  faces: number;
  triangles: number;
  ngons: number;
  area: number;
  volume: number;
  nonManifoldEdges: number;
  looseVertices: number;
}
export { applyMeshOperator } from './apply-mesh-operator';
export { meshStatistics } from './mesh-statistics';
