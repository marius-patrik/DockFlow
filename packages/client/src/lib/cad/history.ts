import type { CadDesign, CadParameterUnit } from '../cad-types';

export interface CadHistoryReport {
  document: CadDesign;
  warnings: string[];
  rolledBackFeatureIds: string[];
}

export const SKETCH_REFERENCE_FIELDS = ['sketchId'] as const;

export interface CadModelParameter {
  featureId: string;
  featureName: string;
  field: string;
  /** Display name: the user's rename, else `Feature.field`. */
  name: string;
  value: number;
  expression?: string | undefined;
}

export const PARAMETER_UNITS: CadParameterUnit[] = ['mm', 'cm', 'm', 'in', 'deg', 'unitless'];
