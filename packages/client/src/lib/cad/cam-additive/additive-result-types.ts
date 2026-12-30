import type { CadCamMove } from '../../cad-types';
import type { CuttingProcess, Pt, Vec3 } from './additive-catalogue';

export interface CuttingResult {
  process: CuttingProcess;
  speedMmMin: number;
  power: number;
  kerfMm: number;
  moves: CadCamMove[];
  piercePoints: Pt[];
  cutLengthMm: number;
  timeSeconds: number;
  gcode: string;
  warnings: string[];
}

export interface NestingPart {
  id: string;
  name?: string | undefined;
  widthMm: number;
  heightMm: number;
  quantity?: number | undefined;
  allowRotate?: boolean | undefined;
}

export interface NestingResult {
  sheetWidthMm: number;
  sheetHeightMm: number;
  placements: Array<{
    partId: string;
    sheet: number;
    x: number;
    y: number;
    widthMm: number;
    heightMm: number;
    rotated: boolean;
  }>;
  sheetsUsed: number;
  utilisation: number;
  unplaced: string[];
}

export interface InspectionResult {
  pointCount: number;
  meanDeviationMm: number;
  rmsDeviationMm: number;
  maxDeviationMm: number;
  withinToleranceFraction: number;
  pass: boolean;
  worst: Array<{ point: Vec3; deviationMm: number }>;
}
