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

/** Reference to a named point of a sketch entity (by entity index). */
export interface CadPointRef {
  entity: number;
  point: 'start' | 'end' | 'mid' | 'center';
}

/**
 * Sketch constraint (docs/plans/fusion360-editor.md § Sketch solver).
 * Dimension kinds carry a driving `value` in mm (degrees for angle);
 * `driven: true` makes a dimension reference-only — measured, never solved.
 */
export type CadConstraint =
  | { id: string; kind: 'coincident'; a: CadPointRef; b: CadPointRef }
  | { id: string; kind: 'pointOnObject'; point: CadPointRef; entity: number }
  | { id: string; kind: 'collinear'; a: number; b: number }
  | { id: string; kind: 'concentric'; a: number; b: number }
  | { id: string; kind: 'midpoint'; point: CadPointRef; entity: number }
  | { id: string; kind: 'tangent'; a: number; b: number }
  | { id: string; kind: 'equal'; a: number; b: number }
  | { id: string; kind: 'parallel'; a: number; b: number }
  | { id: string; kind: 'perpendicular'; a: number; b: number }
  | { id: string; kind: 'horizontal'; entity: number }
  | { id: string; kind: 'vertical'; entity: number }
  | { id: string; kind: 'fix'; point: CadPointRef; x: number; y: number }
  | { id: string; kind: 'symmetry'; a: CadPointRef; b: CadPointRef; axis: number }
  | {
      id: string;
      kind: 'distance';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean;
    }
  | {
      id: string;
      kind: 'distanceX';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean;
    }
  | {
      id: string;
      kind: 'distanceY';
      a: CadPointRef;
      b: CadPointRef;
      value: number;
      driven?: boolean;
    }
  | { id: string; kind: 'length'; entity: number; value: number; driven?: boolean }
  | { id: string; kind: 'radius'; entity: number; value: number; driven?: boolean }
  | { id: string; kind: 'diameter'; entity: number; value: number; driven?: boolean }
  | { id: string; kind: 'angle'; a: number; b: number; value: number; driven?: boolean }
  | {
      id: string;
      kind: 'pointLineDistance';
      point: CadPointRef;
      entity: number;
      value: number;
      driven?: boolean;
    };

export interface CadSketchFeature {
  id: string;
  kind: 'sketch';
  name: string;
  plane: 'XY';
  entities: CadSketchEntity[];
  constraints?: CadConstraint[];
}

/** Entities a constraint touches (for Jacobian sparsity + UI listing). */
export function constraintEntityIndexes(constraint: CadConstraint): number[] {
  switch (constraint.kind) {
    case 'coincident':
    case 'distance':
    case 'distanceX':
    case 'distanceY':
      return [constraint.a.entity, constraint.b.entity];
    case 'pointOnObject':
    case 'midpoint':
    case 'pointLineDistance':
      return [constraint.point.entity, constraint.entity];
    case 'fix':
      return [constraint.point.entity];
    case 'symmetry':
      return [constraint.a.entity, constraint.b.entity, constraint.axis];
    case 'horizontal':
    case 'vertical':
    case 'length':
    case 'radius':
    case 'diameter':
      return [constraint.entity];
    default:
      return [constraint.a, constraint.b];
  }
}

/** Solver diagnostics: first-class output of every sketch solve. */
export interface CadSolveResult {
  entities: CadSketchEntity[];
  status: 'fully-constrained' | 'under-constrained' | 'redundant' | 'conflicting';
  solved: boolean;
  dof: number;
  residualNorm: number;
  iterations: number;
  redundantConstraintIds: string[];
  conflictingConstraintIds: string[];
  unconstrainedEntities: number[];
  dimensionValues: Array<{ id: string; value: number }>;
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
        constraints: [
          {
            id: 'c1',
            kind: 'coincident',
            a: { entity: 0, point: 'end' },
            b: { entity: 1, point: 'start' },
          },
          {
            id: 'c2',
            kind: 'coincident',
            a: { entity: 1, point: 'end' },
            b: { entity: 2, point: 'start' },
          },
          {
            id: 'c3',
            kind: 'coincident',
            a: { entity: 2, point: 'end' },
            b: { entity: 3, point: 'start' },
          },
          {
            id: 'c4',
            kind: 'coincident',
            a: { entity: 3, point: 'end' },
            b: { entity: 0, point: 'start' },
          },
          { id: 'c5', kind: 'horizontal', entity: 0 },
          { id: 'c6', kind: 'horizontal', entity: 2 },
          { id: 'c7', kind: 'vertical', entity: 1 },
          { id: 'c8', kind: 'vertical', entity: 3 },
          { id: 'c9', kind: 'length', entity: 0, value: 50 },
          { id: 'c10', kind: 'length', entity: 1, value: 30 },
          { id: 'c11', kind: 'fix', point: { entity: 0, point: 'start' }, x: -25, y: -15 },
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
