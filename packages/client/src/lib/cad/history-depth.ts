export interface CadFeatureEditField {
  field: string;
  type: 'number' | 'string' | 'boolean' | 'tuple';
  value: number | string | boolean | number[];
}

export interface CadLostReference {
  featureId: string;
  featureName: string;
  field: string;
  missingId: string;
}

export const REFERENCE_FIELDS = ['sketchId', 'planeId', 'profileSketchId', 'pathSketchId'] as const;

export interface CadTimelineEntry {
  kind: 'base' | 'feature' | 'capture';
  id: string;
  name: string;
  index: number;
  featureKind?: string | undefined;
  suppressed?: boolean | undefined;
}
