import type { CadCamSurface } from '../../cad-types';

export type Pt = [number, number];

export type Vec3 = [number, number, number];

export interface AdditiveMachine {
  id: string;
  name: string;
  process: 'fff' | 'sla' | 'sls' | 'metal';
  buildVolumeMm: Vec3;
  layerHeightMm: [number, number];
  defaultLayerHeightMm: number;
  materials: [
    { id: string; name: string; densityGPerCm3: number },
    ...Array<{ id: string; name: string; densityGPerCm3: number }>,
  ];
  /** Volumetric build rate for time estimates, cm³/h. */
  buildRateCm3PerHour: number;
  supportsRequired: boolean;
}

export const ADDITIVE_MACHINES: [AdditiveMachine, ...AdditiveMachine[]] = [
  {
    id: 'fff-generic',
    name: 'Generic FFF printer',
    process: 'fff',
    buildVolumeMm: [220, 220, 250],
    layerHeightMm: [0.08, 0.32],
    defaultLayerHeightMm: 0.2,
    materials: [
      { id: 'pla', name: 'PLA', densityGPerCm3: 1.24 },
      { id: 'petg', name: 'PETG', densityGPerCm3: 1.27 },
      { id: 'abs', name: 'ABS', densityGPerCm3: 1.04 },
      { id: 'nylon-cf', name: 'Nylon-CF', densityGPerCm3: 1.3 },
    ],
    buildRateCm3PerHour: 12,
    supportsRequired: true,
  },
  {
    id: 'sla-generic',
    name: 'Generic SLA resin printer',
    process: 'sla',
    buildVolumeMm: [145, 145, 175],
    layerHeightMm: [0.025, 0.1],
    defaultLayerHeightMm: 0.05,
    materials: [
      { id: 'standard-resin', name: 'Standard resin', densityGPerCm3: 1.1 },
      { id: 'tough-resin', name: 'Tough resin', densityGPerCm3: 1.12 },
    ],
    buildRateCm3PerHour: 35,
    supportsRequired: true,
  },
  {
    id: 'sls-generic',
    name: 'Generic SLS powder printer',
    process: 'sls',
    buildVolumeMm: [200, 200, 200],
    layerHeightMm: [0.08, 0.15],
    defaultLayerHeightMm: 0.1,
    materials: [{ id: 'pa12', name: 'PA12 nylon powder', densityGPerCm3: 1.01 }],
    buildRateCm3PerHour: 60,
    supportsRequired: false,
  },
  {
    id: 'metal-dmls',
    name: 'Metal DMLS / SLM printer',
    process: 'metal',
    buildVolumeMm: [250, 250, 325],
    layerHeightMm: [0.02, 0.06],
    defaultLayerHeightMm: 0.03,
    materials: [
      { id: 'ti6al4v', name: 'Ti6Al4V', densityGPerCm3: 4.43 },
      { id: '316l', name: '316L stainless', densityGPerCm3: 7.9 },
      { id: 'alsi10mg', name: 'AlSi10Mg', densityGPerCm3: 2.67 },
    ],
    buildRateCm3PerHour: 8,
    supportsRequired: true,
  },
];

export interface AdditiveShape {
  kind: 'box' | 'cylinder' | 'sphere' | 'heightfield';
  sizeMm: Vec3;
  surface?: CadCamSurface | undefined;
}

export interface OrientationCandidate {
  id: string;
  label: string;
  rotateXDeg: number;
  rotateYDeg: number;
  fitsBuildVolume: boolean;
  buildHeightMm: number;
  footprintMm: [number, number];
  supportAreaMm2: number;
  supportVolumeMm3: number;
  score: number;
}

export interface AdditiveBuildResult {
  machine: AdditiveMachine;
  orientation: OrientationCandidate;
  candidates: OrientationCandidate[];
  layerHeightMm: number;
  layerCount: number;
  layers: Array<{ zMm: number; contourCount: number; areaMm2: number }>;
  supportPillars: Array<{ x: number; y: number; heightMm: number }>;
  partVolumeMm3: number;
  supportVolumeMm3: number;
  materialId: string;
  massGrams: number;
  estimatedHours: number;
  warnings: string[];
  /** 3MF package parts for the server to zip. */
  threeMfParts: Record<string, string>;
}

export type CuttingProcess = 'laser' | 'plasma' | 'waterjet';

export const CUTTING_PROCESSES: Record<
  CuttingProcess,
  { name: string; kerfMm: number; pierceSeconds: number; powerLabel: string }
> = {
  laser: { name: 'Laser', kerfMm: 0.15, pierceSeconds: 0.4, powerLabel: 'power %' },
  plasma: { name: 'Plasma', kerfMm: 1.2, pierceSeconds: 1.2, powerLabel: 'amps' },
  waterjet: { name: 'Waterjet', kerfMm: 0.8, pierceSeconds: 3, powerLabel: 'pressure bar' },
};
