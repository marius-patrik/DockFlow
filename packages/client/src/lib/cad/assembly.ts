import type { CadComponentInstance, CadJoint } from '../cad-types';

/** Row-major 4×4 matrix: exactly 16 elements. */
export type CadMatrix = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface CadAssemblyEvaluation {
  instances: Array<{
    instance: CadComponentInstance;
    matrix: CadMatrix;
    depth: number;
    path: string[];
  }>;
  joints: Array<{
    joint: CadJoint;
    values: [number, number, number];
    clamped: boolean;
  }>;
  diagnostics: string[];
  bom: Array<{ definitionId: string; name: string; quantity: number; paths: string[] }>;
}
