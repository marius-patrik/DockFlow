import type { CadSketchEntity } from '../../cad-types';
import type { CadImportUnit } from './import-types';

export interface CadImportedSketch {
  layers: Array<{ name: string; entities: CadSketchEntity[] }>;
  declaredUnit?: CadImportUnit;
  warnings: string[];
}

export const MAX_SKETCH_ENTITIES = 20_000;

export const DXF_INSUNITS: Record<number, CadImportUnit> = {
  1: 'in',
  2: 'ft',
  4: 'mm',
  5: 'cm',
  6: 'm',
};

export type SvgMatrix = [number, number, number, number, number, number];
