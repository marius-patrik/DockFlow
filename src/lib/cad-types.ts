/**
 * CAD design document contract (docs/plans/fusion360-editor.md).
 * Import-free and server-safe: the document is a feature program —
 * sketches + extrudes — recomputed by the OCCT kernel server-side.
 * Units are millimetres.
 */

export type CadSketchEntity =
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'arc'; x1: number; y1: number; xm: number; ym: number; x2: number; y2: number }
  | { type: 'circle'; cx: number; cy: number; r: number };

export interface CadSketchFeature {
  id: string;
  kind: 'sketch';
  name: string;
  plane: 'XY';
  entities: CadSketchEntity[];
}

export interface CadExtrudeFeature {
  id: string;
  kind: 'extrude';
  name: string;
  sketchId: string;
  depth: number;
  operation: 'new' | 'join' | 'cut';
  suppressed?: boolean;
}

export type CadFeature = CadSketchFeature | CadExtrudeFeature;

export interface CadDesign {
  version: 1;
  units: 'mm';
  features: CadFeature[];
}

export interface CadMassProperties {
  volume: number;
  area: number;
  centroid: [number, number, number];
  bbox: { min: [number, number, number]; max: [number, number, number] };
}

export interface CadRecomputeResult {
  mesh: { positions: number[]; indices: number[] };
  mass: CadMassProperties;
  featureStates: Array<{ featureId: string; status: string }>;
}

export function defaultCadDesign(): CadDesign {
  return {
    version: 1,
    units: 'mm',
    features: [
      {
        id: 'sketch-1',
        kind: 'sketch',
        name: 'Sketch1',
        plane: 'XY',
        entities: [
          { type: 'line', x1: -25, y1: -15, x2: 25, y2: -15 },
          { type: 'line', x1: 25, y1: -15, x2: 25, y2: 15 },
          { type: 'line', x1: 25, y1: 15, x2: -25, y2: 15 },
          { type: 'line', x1: -25, y1: 15, x2: -25, y2: -15 },
        ],
      },
      {
        id: 'extrude-1',
        kind: 'extrude',
        name: 'Extrude1',
        sketchId: 'sketch-1',
        depth: 10,
        operation: 'new',
      },
    ],
  };
}
