import type {
  CadConstraint,
  CadDesign,
  CadFeature,
  CadPointRef,
  CadRecomputeResult,
  CadSketchEntity,
  CadSolidFeature,
} from '@dockflow/plugin-cad/functions/cad-types';
import type { normalizeCustomisation } from '@dockflow/plugin-cad/functions/customisation';
import type { RefObject } from 'react';

/** State + callbacks CadPanel hands to its toolbar/command hook
 * (useCadToolbar) and the solid toolbar group (CadSolidToolbar). */
export interface CadToolbarContext {
  design: CadDesign;
  sketch: CadFeature | undefined;
  extrude: CadFeature | undefined;
  sketchConstraints: CadConstraint[];
  selectedEntities: number[];
  draftPoints: Array<[number, number]>;
  result: CadRecomputeResult | null;
  cadPrefs: ReturnType<typeof normalizeCustomisation>['preferences'];
  fileRef: RefObject<HTMLInputElement | null>;
  addRectangle: () => void;
  addCircle: () => void;
  closeDraft: () => void;
  addConstraint: (constraint: CadConstraint) => void;
  addSolidFeature: (feature: CadSolidFeature) => void;
  setSketchEntities: (entities: CadSketchEntity[], constraints?: CadConstraint[]) => void;
  applyDesign: (next: CadDesign) => void;
  setError: (error: string | null) => void;
  newDesign: () => Promise<void>;
  downloadStep: () => Promise<void>;
  entityPoint: (entity: CadSketchEntity, point: CadPointRef['point']) => [number, number];
}
let featureCounter = 100;
export function nextFeatureId(kind: string) {
  featureCounter += 1;
  return `${kind}-${featureCounter}`;
}

let constraintCounter = 100;
export function nextConstraintId() {
  constraintCounter += 1;
  return `c${constraintCounter}`;
}

/** Dimension entry with inline units: 25, 25mm, 1in, 1/2in, 2.5cm. */
export function parseDimensionInput(text: string): number | null {
  const match = text.trim().match(/^(-?[\d.]+(?:\/[\d.]+)?)\s*(mm|cm|in|")?$/i);
  if (!match) return null;
  const [numerator = Number.NaN, denominator] = (match[1] ?? '').split('/').map(Number);
  const value = denominator ? numerator / denominator : numerator;
  if (!Number.isFinite(value)) return null;
  const unit = (match[2] ?? 'mm').toLowerCase();
  return value * (unit === 'cm' ? 10 : unit === 'mm' ? 1 : 25.4);
}

export const CONSTRAINT_GLYPHS: Record<CadConstraint['kind'], string> = {
  coincident: '≡',
  pointOnObject: '∈',
  collinear: '∥≡',
  concentric: '◎',
  midpoint: '▽',
  tangent: '⌒',
  equal: '=',
  parallel: '∥',
  perpendicular: '⊥',
  horizontal: '─',
  vertical: '│',
  fix: '⚓',
  symmetry: '⇋',
  distance: '↔',
  distanceX: '↔x',
  distanceY: '↔y',
  length: '↔',
  radius: 'R',
  diameter: '⌀',
  angle: '∠',
  pointLineDistance: '↕',
};
