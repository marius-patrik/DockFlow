import type { CadPhysicalMaterial, CadSimulationStudy } from '../../cad-types';

export const SIMULATION_STUDY_TYPES = [
  'static',
  'nonlinear',
  'modal',
  'thermal',
  'thermal-transient',
  'thermal-stress',
  'buckling',
  'fatigue',
  'shape-optimisation',
] as const;

export interface Grid {
  nx: number;
  ny: number;
  nz: number;
  min: [number, number, number];
  size: [number, number, number];
  elements: number[][]; // 8 node ids each
  nodePos: Float64Array; // active nodes only, xyz
  nodeId: Int32Array; // grid index -> active id or -1
  elementCentres: Array<[number, number, number]>;
}

export const CORNERS: Array<[number, number, number]> = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];

export const SIGNS: Array<[number, number, number]> = CORNERS.map(([i, j, k]) => [
  i ? 1 : -1,
  j ? 1 : -1,
  k ? 1 : -1,
]);

export interface LinearSystem {
  matvec: (x: Float64Array, out: Float64Array) => void;
  diag: Float64Array;
  size: number;
}

export interface SimulationInput {
  mesh: { positions: number[]; indices: number[] };
  study: CadSimulationStudy;
  material: CadPhysicalMaterial;
  /** Per-element stiffness scale (SIMP density^p, parity §12). */
  elementScales?: number[] | undefined;
}
