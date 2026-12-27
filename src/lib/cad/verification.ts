import type {
  CadCamSetup,
  CadDesign,
  CadFeature,
  CadMassProperties,
  CadRecomputeResult,
  CadSimulationStudy,
} from '../cad-types';
import { defaultCadDesign } from '../cad-types';
import { clampJointValues, evaluateAssembly } from './assembly';
import { generateCamToolpaths } from './cam';
import { simulateCamToolpaths } from './cam-post';
import { createDefaultDrawing, generateDrawing } from './drawings';
import { findMaterial, PHYSICAL_MATERIAL_LIBRARY } from './materials';
import {
  bendAllowance,
  bendDeduction,
  DEFAULT_SHEET_METAL_RULE,
  sheetMetalFlatPattern,
} from './sheet-metal';
import { solveSimulation } from './simulation';
import { solveSketch } from './solve-sketch';

/**
 * Verification harness (Fusion parity §20): fixture corpus with
 * analytic reference mass properties, a feature matrix with canonical
 * inputs, and named harnesses (mass, STEP round-trip, assembly,
 * sheet-metal, simulation, CAM, drawing, sketch solver). Every check
 * states its tolerance and analytic source; a box flips only on a
 * named check here. Pure and server-safe — kernel recomputes are
 * injected by the caller (server procedure / smoke), so the same
 * report backs the panel, MCP agents, unit tests and cad-smoke.
 */

export type CadHarnessId =
  | 'fixtures'
  | 'mass'
  | 'step'
  | 'feature-matrix'
  | 'assembly'
  | 'sheet-metal'
  | 'simulation'
  | 'cam'
  | 'drawing'
  | 'sketch-solver';

export const CAD_HARNESSES: Array<{ id: CadHarnessId; label: string; needsKernel: boolean }> = [
  { id: 'fixtures', label: 'Fixture corpus', needsKernel: true },
  { id: 'mass', label: 'Mass properties', needsKernel: true },
  { id: 'step', label: 'STEP round-trip', needsKernel: true },
  { id: 'feature-matrix', label: 'Feature matrix', needsKernel: true },
  { id: 'assembly', label: 'Assembly', needsKernel: false },
  { id: 'sheet-metal', label: 'Sheet metal', needsKernel: false },
  { id: 'simulation', label: 'Simulation', needsKernel: false },
  { id: 'cam', label: 'CAM', needsKernel: false },
  { id: 'drawing', label: 'Drawing', needsKernel: false },
  { id: 'sketch-solver', label: 'Sketch solver', needsKernel: false },
];

export interface CadVerificationCheck {
  id: string;
  harness: CadHarnessId;
  label: string;
  pass: boolean;
  expected: number | string;
  actual: number | string;
  tolerance: string;
  detail: string;
}

export interface CadVerificationReport {
  checks: CadVerificationCheck[];
  summary: {
    total: number;
    passed: number;
    failed: number;
    kernelAvailable: boolean;
    ranAt: string;
  };
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

function numericCheck(input: {
  id: string;
  harness: CadHarnessId;
  label: string;
  expected: number;
  actual: number;
  /** Relative tolerance (fraction of expected). */
  relTol: number;
  detail: string;
}): CadVerificationCheck {
  const pass =
    Number.isFinite(input.actual) &&
    Math.abs(input.actual - input.expected) <= Math.abs(input.expected) * input.relTol + 1e-9;
  return {
    id: input.id,
    harness: input.harness,
    label: input.label,
    pass,
    expected: round(input.expected),
    actual: round(input.actual),
    tolerance: `±${input.relTol * 100}% relative`,
    detail: input.detail,
  };
}

function booleanCheck(input: {
  id: string;
  harness: CadHarnessId;
  label: string;
  pass: boolean;
  expected: string;
  actual: string;
  detail: string;
}): CadVerificationCheck {
  return { ...input, tolerance: 'exact' };
}

// ---------------------------------------------------------------- fixtures

export interface CadFixture {
  id: string;
  name: string;
  design: CadDesign;
  reference: { volume: number; area: number; centroid: [number, number, number] };
  /** Relative tolerance for volume/area; centroid uses mm absolute. */
  relTol: number;
  centroidTolMm: number;
  derivation: string;
}

const box = (
  id: string,
  size: [number, number, number],
  origin: [number, number, number],
  operation: 'new' | 'join' = 'new',
): CadFeature => ({ id, kind: 'primitive', name: id, shape: 'box', size, origin, operation });

const rectSketch = (id: string, width: number, height: number): CadFeature => ({
  id,
  kind: 'sketch',
  name: id,
  plane: 'XY',
  entities: [
    { type: 'line', x1: -width / 2, y1: -height / 2, x2: width / 2, y2: -height / 2 },
    { type: 'line', x1: width / 2, y1: -height / 2, x2: width / 2, y2: height / 2 },
    { type: 'line', x1: width / 2, y1: height / 2, x2: -width / 2, y2: height / 2 },
    { type: 'line', x1: -width / 2, y1: height / 2, x2: -width / 2, y2: -height / 2 },
  ],
});

const designOf = (features: CadFeature[], extra: Partial<CadDesign> = {}): CadDesign => ({
  version: 1,
  units: 'mm',
  features,
  ...extra,
});

// L-bracket: base plate 60×40×6 + wall 60×6×34 standing on its back edge.
const bracketVolume = 60 * 40 * 6 + 60 * 6 * 34;
const bracketArea = 2 * (60 * 40 + 60 * 6 + 40 * 6) + 2 * (60 * 6 + 60 * 34 + 6 * 34) - 2 * 60 * 6;
// Housing: 80×60×40 box shelled 3 mm, top open (cavity 74×54×37).
const housingVolume = 80 * 60 * 40 - 74 * 54 * 37;
const housingArea =
  80 * 60 + 2 * (80 * 40 + 60 * 40) + (80 * 60 - 74 * 54) + 74 * 54 + 2 * (74 * 37 + 54 * 37);
// Gear blank: cylinder r30 h12 with ⌀10 through bore.
const gearVolume = Math.PI * (30 * 30 - 5 * 5) * 12;
const gearArea = 2 * Math.PI * 30 * 12 + 2 * Math.PI * (30 * 30 - 5 * 5) + 2 * Math.PI * 5 * 12;
// Sheet-metal tray: 100×60 base, 20 mm north edge flange, steel 2 mm rule.
// Reference volume is the developed blank × thickness; the bend region
// makes the folded solid differ slightly, stated in relTol (1%).
const trayDeveloped = bendAllowance(90, 2, 2, 0.44) + 20 - 2 - (2 + 2);
const trayBlankArea = 100 * (60 + trayDeveloped);

export const CAD_FIXTURES: CadFixture[] = [
  {
    id: 'bracket',
    name: 'L-bracket 60×40×40',
    design: designOf([
      box('base', [60, 40, 6], [0, 0, 3]),
      box('wall', [60, 6, 34], [0, -17, 23], 'join'),
    ]),
    reference: {
      volume: bracketVolume,
      area: bracketArea,
      centroid: [
        0,
        (60 * 6 * 34 * -17) / bracketVolume,
        (60 * 40 * 6 * 3 + 60 * 6 * 34 * 23) / bracketVolume,
      ],
    },
    relTol: 0.001,
    centroidTolMm: 0.01,
    derivation: 'two joined plates, contact face removed from area',
  },
  {
    id: 'housing',
    name: 'Housing 80×60×40, 3 mm shell',
    design: designOf([
      box('body', [80, 60, 40], [0, 0, 20]),
      { id: 'shell', kind: 'shell', name: 'Shell', thickness: 3, openFaces: 'top' },
    ]),
    reference: {
      volume: housingVolume,
      area: housingArea,
      centroid: [0, 0, (80 * 60 * 40 * 20 - 74 * 54 * 37 * 21.5) / housingVolume],
    },
    relTol: 0.001,
    centroidTolMm: 0.01,
    derivation: 'outer box minus 74×54×37 cavity; rim + inner walls in area',
  },
  {
    id: 'gear-blank',
    name: 'Gear blank ⌀60×12, ⌀10 bore',
    design: designOf([
      {
        id: 'blank',
        kind: 'primitive',
        name: 'Blank',
        shape: 'cylinder',
        size: [30, 12, 0],
        origin: [0, 0, 6],
        operation: 'new',
      },
      {
        id: 'bore',
        kind: 'hole',
        name: 'Bore',
        position: [0, 0],
        diameter: 10,
        depth: 12,
        throughAll: true,
        holeType: 'simple',
      },
    ]),
    reference: { volume: gearVolume, area: gearArea, centroid: [0, 0, 6] },
    relTol: 0.001,
    centroidTolMm: 0.01,
    derivation: 'annulus π(R²−r²)h; outer + annular faces + bore wall',
  },
  {
    id: 'sheet-tray',
    name: 'Sheet-metal tray 100×60, 20 mm flange',
    design: designOf(
      [
        rectSketch('base-sketch', 100, 60),
        {
          id: 'base',
          kind: 'flange',
          name: 'Base flange',
          sketchId: 'base-sketch',
          operation: 'new',
        },
        {
          id: 'north',
          kind: 'edgeFlange',
          name: 'North flange',
          edges: ['north'],
          height: 20,
          angle: 90,
        },
      ],
      { sheetMetalRule: { ...DEFAULT_SHEET_METAL_RULE } },
    ),
    reference: {
      volume: trayBlankArea * 2,
      area: 2 * trayBlankArea + 2 * (100 + 60 + trayDeveloped) * 2,
      // Composite centroid: base plate 100×60×2 at y0/z1 plus wall
      // 100×2×18 at y29/z11 (bend region is the residual).
      centroid: [0, (3600 * 29) / (trayBlankArea * 2), (12000 + 3600 * 11) / (trayBlankArea * 2)],
    },
    relTol: 0.01,
    centroidTolMm: 1,
    derivation:
      'developed blank (bend allowance, K=0.44) × 2 mm; composite base+wall centroid',
  },
];

/** Mass-properties harness: computed vs analytic reference per fixture. */
export function compareMassProperties(
  fixture: CadFixture,
  mass: CadMassProperties,
): CadVerificationCheck[] {
  const checks = [
    numericCheck({
      id: `mass.${fixture.id}.volume`,
      harness: 'mass',
      label: `${fixture.name} volume`,
      expected: fixture.reference.volume,
      actual: mass.volume,
      relTol: fixture.relTol,
      detail: fixture.derivation,
    }),
    numericCheck({
      id: `mass.${fixture.id}.area`,
      harness: 'mass',
      label: `${fixture.name} area`,
      expected: fixture.reference.area,
      actual: mass.area,
      relTol: fixture.relTol,
      detail: fixture.derivation,
    }),
  ];
  const axes = ['x', 'y', 'z'] as const;
  axes.forEach((axis, index) => {
    const expected = fixture.reference.centroid[index];
    const actual = mass.centroid[index];
    checks.push({
      id: `mass.${fixture.id}.centroid-${axis}`,
      harness: 'mass',
      label: `${fixture.name} centroid ${axis}`,
      pass: Math.abs(actual - expected) <= fixture.centroidTolMm,
      expected: round(expected),
      actual: round(actual),
      tolerance: `±${fixture.centroidTolMm} mm`,
      detail: fixture.derivation,
    });
  });
  return checks;
}

/** STEP round-trip harness: export → re-import mass/topology comparison. */
export function compareStepRoundTrip(
  before: CadMassProperties,
  after: CadMassProperties,
): CadVerificationCheck[] {
  const checks = [
    numericCheck({
      id: 'step.volume',
      harness: 'step',
      label: 'STEP round-trip volume',
      expected: before.volume,
      actual: after.volume,
      relTol: 0.001,
      detail: 'export → re-import, analytic solid preserved',
    }),
    numericCheck({
      id: 'step.area',
      harness: 'step',
      label: 'STEP round-trip area',
      expected: before.area,
      actual: after.area,
      relTol: 0.001,
      detail: 'surface area preserved (topology proxy with bbox)',
    }),
  ];
  const span = (mass: CadMassProperties, axis: number) => mass.bbox.max[axis] - mass.bbox.min[axis];
  (['x', 'y', 'z'] as const).forEach((axis, index) => {
    checks.push(
      numericCheck({
        id: `step.bbox-${axis}`,
        harness: 'step',
        label: `STEP round-trip bbox ${axis} span`,
        expected: span(before, index),
        actual: span(after, index),
        relTol: 0.001,
        detail: 'bounding box preserved on every axis',
      }),
    );
  });
  return checks;
}

// ------------------------------------------------------------ feature matrix

export interface CadFeatureMatrixEntry {
  kind: string;
  design: CadDesign;
  expectedVolume: number;
  relTol: number;
  derivation: string;
}

const primitive = (
  shape: 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus',
  size: [number, number, number],
  origin: [number, number, number] = [0, 0, 0],
): CadFeature => ({
  id: shape,
  kind: 'primitive',
  name: shape,
  shape,
  size,
  origin,
  operation: 'new',
});

export const CAD_FEATURE_MATRIX: CadFeatureMatrixEntry[] = [
  {
    kind: 'extrude-rect',
    design: designOf([
      rectSketch('s', 50, 30),
      { id: 'e', kind: 'extrude', name: 'Extrude', sketchId: 's', depth: 10, operation: 'new' },
    ]),
    expectedVolume: 15000,
    relTol: 0.001,
    derivation: '50×30×10 prism',
  },
  {
    kind: 'extrude-circle',
    design: designOf([
      {
        id: 's',
        kind: 'sketch',
        name: 's',
        plane: 'XY',
        entities: [{ type: 'circle', cx: 0, cy: 0, r: 10 }],
      },
      { id: 'e', kind: 'extrude', name: 'Extrude', sketchId: 's', depth: 10, operation: 'new' },
    ]),
    expectedVolume: Math.PI * 100 * 10,
    relTol: 0.001,
    derivation: 'πr²h cylinder',
  },
  {
    kind: 'revolve',
    design: designOf([
      {
        id: 's',
        kind: 'sketch',
        name: 's',
        plane: 'XY',
        entities: [
          { type: 'line', x1: 10, y1: -5, x2: 20, y2: -5 },
          { type: 'line', x1: 20, y1: -5, x2: 20, y2: 5 },
          { type: 'line', x1: 20, y1: 5, x2: 10, y2: 5 },
          { type: 'line', x1: 10, y1: 5, x2: 10, y2: -5 },
        ],
      },
      {
        id: 'r',
        kind: 'revolve',
        name: 'Revolve',
        sketchId: 's',
        axis: 'y',
        angle: 360,
        operation: 'new',
      },
    ]),
    expectedVolume: Math.PI * (20 * 20 - 10 * 10) * 10,
    relTol: 0.002,
    derivation: 'hollow cylinder π(R²−r²)h about the sketch y axis',
  },
  {
    kind: 'primitive-sphere',
    design: designOf([primitive('sphere', [10, 0, 0])]),
    expectedVolume: (4 / 3) * Math.PI * 1000,
    relTol: 0.001,
    derivation: '4/3πr³',
  },
  {
    kind: 'primitive-cone',
    design: designOf([primitive('cone', [10, 5, 12], [0, 0, 6])]),
    expectedVolume: ((Math.PI * 12) / 3) * (100 + 50 + 25),
    relTol: 0.001,
    derivation: 'frustum πh/3(R²+Rr+r²)',
  },
  {
    kind: 'primitive-torus',
    design: designOf([primitive('torus', [20, 5, 0])]),
    expectedVolume: 2 * Math.PI * Math.PI * 20 * 25,
    relTol: 0.002,
    derivation: '2π²Rr²',
  },
  {
    kind: 'hole',
    design: designOf([
      box('body', [50, 30, 10], [0, 0, 5]),
      {
        id: 'h',
        kind: 'hole',
        name: 'Hole',
        position: [10, 5],
        diameter: 6,
        depth: 10,
        throughAll: true,
        holeType: 'simple',
      },
    ]),
    expectedVolume: 15000 - Math.PI * 9 * 10,
    relTol: 0.001,
    derivation: 'plate minus ⌀6 through cylinder',
  },
  {
    kind: 'hole-counterbore',
    design: designOf([
      box('body', [50, 30, 10], [0, 0, 5]),
      {
        id: 'h',
        kind: 'hole',
        name: 'Hole',
        position: [10, 5],
        diameter: 6,
        depth: 10,
        holeType: 'counterbore',
        counterboreDiameter: 10,
        counterboreDepth: 3,
      },
    ]),
    expectedVolume: 15000 - (Math.PI * 25 * 3 + Math.PI * 9 * 7),
    relTol: 0.001,
    derivation: 'plate minus ⌀10×3 counterbore and ⌀6×7 shaft',
  },
  {
    kind: 'shell',
    design: CAD_FIXTURES[1].design,
    expectedVolume: housingVolume,
    relTol: 0.001,
    derivation: 'outer box minus cavity (housing fixture)',
  },
  {
    kind: 'fillet',
    design: designOf([
      box('body', [50, 30, 10], [0, 0, 5]),
      { id: 'f', kind: 'fillet', name: 'Fillet', radius: 2, edges: 'vertical' },
    ]),
    expectedVolume: 15000 - 4 * (4 - Math.PI) * 10,
    relTol: 0.002,
    derivation: 'four vertical corners lose (r²−πr²/4)×h each',
  },
  {
    kind: 'chamfer',
    design: designOf([
      box('body', [50, 30, 10], [0, 0, 5]),
      { id: 'c', kind: 'chamfer', name: 'Chamfer', distance: 2, edges: 'vertical' },
    ]),
    expectedVolume: 15000 - 4 * 2 * 10,
    relTol: 0.001,
    derivation: 'four vertical corners lose (d²/2)×h each',
  },
  {
    kind: 'mirror',
    design: designOf([
      box('body', [20, 10, 10], [20, 0, 5]),
      { id: 'm', kind: 'mirror', name: 'Mirror', plane: 'YZ', offset: 0, operation: 'join' },
    ]),
    expectedVolume: 4000,
    relTol: 0.001,
    derivation: 'offset box mirrored across YZ doubles volume',
  },
  {
    kind: 'pattern-rectangular',
    design: designOf([
      box('body', [10, 10, 10], [0, 0, 5]),
      {
        id: 'p',
        kind: 'pattern',
        name: 'Pattern',
        patternType: 'rectangular',
        counts: [3, 2, 1],
        spacing: [20, 20, 0],
      },
    ]),
    expectedVolume: 6000,
    relTol: 0.001,
    derivation: '3×2 instances of a 10 mm cube',
  },
  {
    kind: 'scale',
    design: designOf([
      box('body', [10, 10, 10], [0, 0, 5]),
      { id: 's', kind: 'scale', name: 'Scale', factors: [2, 1, 1], origin: [0, 0, 0] },
    ]),
    expectedVolume: 2000,
    relTol: 0.001,
    derivation: 'volume scales by factor product',
  },
  {
    kind: 'move-copy',
    design: designOf([
      box('body', [10, 10, 10], [0, 0, 5]),
      { id: 'm', kind: 'move', name: 'Move', translation: [30, 0, 0], copy: true },
    ]),
    expectedVolume: 2000,
    relTol: 0.001,
    derivation: 'original plus translated copy',
  },
  {
    kind: 'split',
    design: designOf([
      box('body', [40, 10, 10], [0, 0, 5]),
      { id: 's', kind: 'split', name: 'Split', plane: 'YZ', offset: 0, keep: 'positive' },
    ]),
    expectedVolume: 2000,
    relTol: 0.001,
    derivation: 'positive half of a centred box',
  },
  {
    kind: 'pipe',
    design: designOf([
      {
        id: 'p',
        kind: 'pipe',
        name: 'Pipe',
        path: [
          [0, 0, 0],
          [0, 0, 50],
        ],
        diameter: 10,
        operation: 'new',
      },
    ]),
    expectedVolume: Math.PI * 25 * 50,
    relTol: 0.002,
    derivation: 'straight pipe is a ⌀10×50 cylinder',
  },
  {
    kind: 'loft',
    design: designOf([
      rectSketch('s', 40, 40),
      {
        id: 'l',
        kind: 'loft',
        name: 'Loft',
        sections: [
          { sketchId: 's', z: 0, scale: 1 },
          { sketchId: 's', z: 30, scale: 0.5 },
        ],
        ruled: true,
        operation: 'new',
      },
    ]),
    expectedVolume: 10 * (1600 + 400 + 800),
    relTol: 0.002,
    derivation: 'square frustum h/3(A₁+A₂+√A₁A₂)',
  },
  {
    kind: 'sweep',
    design: designOf([
      rectSketch('s', 10, 10),
      {
        id: 'sw',
        kind: 'sweep',
        name: 'Sweep',
        sketchId: 's',
        path: [
          [0, 0, 0],
          [0, 0, 40],
        ],
        operation: 'new',
      },
    ]),
    expectedVolume: 4000,
    relTol: 0.002,
    derivation: '10×10 profile swept 40 mm straight',
  },
];

/** Feature-matrix check for one entry against its recompute mass. */
export function compareFeatureMatrix(
  entry: CadFeatureMatrixEntry,
  mass: CadMassProperties,
): CadVerificationCheck {
  return numericCheck({
    id: `feature-matrix.${entry.kind}`,
    harness: 'feature-matrix',
    label: `Feature ${entry.kind} volume`,
    expected: entry.expectedVolume,
    actual: mass.volume,
    relTol: entry.relTol,
    detail: entry.derivation,
  });
}

// ------------------------------------------------------------- pure harnesses

export function sheetMetalHarness(): CadVerificationCheck[] {
  const allowance = bendAllowance(90, 2, 2, 0.44);
  const deduction = bendDeduction(90, 2, 2, 0.44);
  const pattern = sheetMetalFlatPattern(CAD_FIXTURES[3].design);
  return [
    numericCheck({
      id: 'sheet-metal.bend-allowance',
      harness: 'sheet-metal',
      label: 'Bend allowance 90° r2 t2 K0.44',
      expected: (Math.PI / 2) * 2.88,
      actual: allowance,
      relTol: 1e-9,
      detail: 'hand-computed neutral-axis arc (π/2)(r+Kt)',
    }),
    numericCheck({
      id: 'sheet-metal.bend-deduction',
      harness: 'sheet-metal',
      label: 'Bend deduction 90° r2 t2 K0.44',
      expected: 8 - (Math.PI / 2) * 2.88,
      actual: deduction,
      relTol: 1e-9,
      detail: 'hand-computed 2×setback − allowance, setback (r+t)tan45°=4',
    }),
    numericCheck({
      id: 'sheet-metal.flat-width',
      harness: 'sheet-metal',
      label: 'Tray flat-pattern width',
      expected: 100,
      actual: pattern.extents.width,
      relTol: 1e-9,
      detail: 'base width unchanged by a north flange',
    }),
    numericCheck({
      id: 'sheet-metal.flat-height',
      harness: 'sheet-metal',
      label: 'Tray flat-pattern developed height',
      expected: 60 + trayDeveloped,
      actual: pattern.extents.height,
      relTol: 1e-9,
      detail: 'base 60 + allowance + flange 20 − thickness − setback',
    }),
    numericCheck({
      id: 'sheet-metal.flat-mass',
      harness: 'sheet-metal',
      label: 'Tray flat-pattern mass',
      expected: (trayBlankArea * 2 * 7.85) / 1000,
      actual: pattern.massGrams,
      relTol: 1e-6,
      detail: 'blank area × thickness × steel density 7.85 g/cm³',
    }),
  ];
}

const boxMesh = (size: [number, number, number]) => {
  const [x, y, z] = size;
  const corners = [
    [0, 0, 0],
    [x, 0, 0],
    [x, y, 0],
    [0, y, 0],
    [0, 0, z],
    [x, 0, z],
    [x, y, z],
    [0, y, z],
  ];
  const quads = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  const indices: number[] = [];
  for (const [a, b, c, d] of quads) indices.push(a, b, c, a, c, d);
  return { positions: corners.flat(), indices };
};

export function simulationHarness(): CadVerificationCheck[] {
  const steel = findMaterial(designOf([]), 'steel-mild') ?? PHYSICAL_MATERIAL_LIBRARY[0];
  const study: CadSimulationStudy = {
    id: 'cantilever',
    name: 'Cantilever',
    type: 'static',
    divisions: 14,
    constraints: [{ id: 'c', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } }],
    loads: [
      {
        id: 'l',
        kind: 'force',
        selector: { kind: 'face', axis: 0, side: 'max' },
        vector: [0, 0, -100],
      },
    ],
  };
  const result = solveSimulation({ mesh: boxMesh([100, 10, 10]), material: steel, study });
  // Analytic: I = bh³/12 = 833.3 mm⁴, E = 200 GPa.
  const inertia = (10 * 10 ** 3) / 12;
  const analyticDeflection = (100 * 100 ** 3) / (3 * 200_000 * inertia);
  const analyticStress = (100 * 100 * 5) / inertia;
  const deflection = result.maxDisplacementMm ?? 0;
  const stress = result.maxVonMisesMpa ?? 0;
  return [
    numericCheck({
      id: 'simulation.reaction-balance',
      harness: 'simulation',
      label: 'Cantilever reaction balances 100 N tip load',
      expected: 100,
      actual: result.reactionsN?.[2] ?? 0,
      relTol: 0.001,
      detail: 'static equilibrium, exact',
    }),
    {
      id: 'simulation.cantilever-deflection',
      harness: 'simulation',
      label: 'Cantilever tip deflection vs PL³/3EI',
      pass: deflection >= analyticDeflection * 0.5 && deflection <= analyticDeflection * 1.05,
      expected: round(analyticDeflection),
      actual: round(deflection),
      tolerance: 'analytic −50%…+5% (voxel hex-8 locking stiffens)',
      detail: `PL³/3EI with I=${round(inertia)} mm⁴, E=200 GPa, divisions=14`,
    },
    {
      id: 'simulation.cantilever-stress',
      harness: 'simulation',
      label: 'Cantilever root stress vs Mc/I',
      pass: stress >= analyticStress * 0.4 && stress <= analyticStress * 1.25,
      expected: round(analyticStress),
      actual: round(stress),
      tolerance: 'analytic −60%…+25% (voxel stress recovery)',
      detail: 'Mc/I at the fixed face, c=5 mm',
    },
  ];
}

export function camHarness(): CadVerificationCheck[] {
  const design = designOf([]);
  const modelBounds = {
    min: [-25, -15, 0] as [number, number, number],
    max: [25, 15, 10] as [number, number, number],
  };
  const setup: CadCamSetup = {
    id: 'verify-setup',
    name: 'Verification setup',
    stock: { kind: 'from-body', sizeMm: [54, 34, 12], offsetMm: [2, 2, 2] },
    wcs: { originMm: [0, 0, 12], axes: 'xyz', offsetCode: 'G54' },
    machineId: 'mill-3axis',
    materialId: 'aluminium-6061',
    fixtureName: 'Vice',
    operations: [
      {
        id: 'face',
        name: 'Face',
        kind: 'face',
        toolId: 'em10-flat',
        geometry: { kind: 'rect', x: -27, y: -17, width: 54, height: 34 },
        depthMm: 2,
        stepdownMm: 2,
      },
      {
        id: 'pocket',
        name: 'Pocket',
        kind: 'pocket',
        toolId: 'em6-flat',
        geometry: { kind: 'rect', x: -15, y: -10, width: 30, height: 20 },
        depthMm: 5,
        stepdownMm: 2.5,
        finishingPasses: 1,
      },
      {
        id: 'contour',
        name: 'Contour',
        kind: 'contour',
        toolId: 'em6-flat',
        geometry: { kind: 'rect', x: -25, y: -15, width: 50, height: 30 },
        depthMm: 10,
        stepdownMm: 5,
        tabs: { count: 4, widthMm: 6, heightMm: 1.5 },
      },
      {
        id: 'drill',
        name: 'Drill',
        kind: 'drill',
        toolId: 'drill5',
        geometry: {
          kind: 'points',
          points: [
            [-20, -10],
            [20, -10],
            [20, 10],
            [-20, 10],
          ],
        },
        depthMm: 12,
        drillCycle: 'peck',
        peckMm: 3,
      },
    ],
  };
  const result = generateCamToolpaths({ design, setup, modelBounds });
  const sim = simulateCamToolpaths({ design, setup, result, modelBounds });
  const stock = result.stockBounds;
  const cutting = result.operations.flatMap((op) =>
    op.moves.filter((move) => move.type !== 'rapid'),
  );
  const insideStock = cutting.every(
    (move) =>
      move.x >= stock.min[0] - 6 &&
      move.x <= stock.max[0] + 6 &&
      move.y >= stock.min[1] - 6 &&
      move.y <= stock.max[1] + 6 &&
      // Move Z is WCS-relative (origin at stock top): deepest legal
      // cut is the stock bottom, −(stock height).
      move.z >= stock.min[2] - stock.max[2] - 0.001,
  );
  return [
    booleanCheck({
      id: 'cam.toolpath-bounds',
      harness: 'cam',
      label: 'Cutting moves stay within stock (tool-radius margin)',
      pass: cutting.length > 0 && insideStock,
      expected: 'all cutting moves inside stock XY+6 mm, Z at/above stock bottom (WCS-relative)',
      actual: `${cutting.length} cutting moves, inside=${insideStock}`,
      detail: 'face + pocket + drill canonical setup on 54×34×12 stock',
    }),
    booleanCheck({
      id: 'cam.stock-removal',
      harness: 'cam',
      label: 'Stock-removal volume in (0, stock volume)',
      pass: sim.removedVolumeMm3 > 0 && sim.removedVolumeMm3 < sim.stockVolumeMm3,
      expected: `0 < removed < ${round(sim.stockVolumeMm3)} mm³`,
      actual: `${round(sim.removedVolumeMm3)} mm³ removed`,
      detail: 'heightfield stock simulation of the canonical setup',
    }),
    booleanCheck({
      id: 'cam.no-gouge',
      harness: 'cam',
      label: 'No gouge cells; rapid-in-stock moves reported',
      pass: sim.gougeCells === 0,
      expected: 'gougeCells=0 (rapid-in-stock count surfaced as a warning)',
      actual: `gougeCells=${sim.gougeCells}, rapidInStockMoves=${sim.rapidInStockMoves}`,
      detail: 'toolpaths never cut below the model; rapids ending in stock are counted + warned',
    }),
  ];
}

export function drawingHarness(): CadVerificationCheck[] {
  const design = defaultCadDesign();
  design.features.push({
    id: 'hole-1',
    kind: 'hole',
    name: 'Hole1',
    position: [10, 5],
    diameter: 6,
    depth: 10,
    throughAll: true,
    holeType: 'simple',
  });
  const result: CadRecomputeResult = {
    mesh: boxMesh([50, 30, 10]),
    mass: {
      volume: 15000,
      area: 4600,
      centroid: [0, 0, 5],
      inertia: [1, 1, 1],
      bbox: { min: [-25, -15, 0], max: [25, 15, 10] },
    },
    featureStates: [],
    referenceGeometry: [],
  };
  // Shift the box mesh to the centred bbox the default design occupies.
  result.mesh.positions = result.mesh.positions.map((value, index) =>
    index % 3 === 0 ? value - 25 : index % 3 === 1 ? value - 15 : value,
  );
  const drawing = createDefaultDrawing('Verification');
  drawing.dimensions = [
    {
      id: 'dim-width',
      viewId: 'view-front',
      kind: 'linear-horizontal',
      points: [
        [-25, 0, 0],
        [25, 0, 0],
      ],
      tolerance: { mode: 'symmetric', plusMm: 0.1 },
    },
  ];
  const generated = generateDrawing({ design, drawing, result, designName: 'Verification' });
  const texts = generated.sheets[0].primitives
    .filter((p) => p.kind === 'text')
    .map((p) => (p.kind === 'text' ? p.text : ''));
  const dimensionText = texts.find((text) => text.includes('±')) ?? '';
  return [
    booleanCheck({
      id: 'drawing.dimension-value',
      harness: 'drawing',
      label: 'Driven dimension equals model width 50 mm',
      pass: dimensionText.includes('50.00 ±0.10'),
      expected: '50.00 ±0.10',
      actual: dimensionText || '(no dimension text)',
      detail: 'dimension points span the 50 mm model parameter',
    }),
    booleanCheck({
      id: 'drawing.view-geometry',
      harness: 'drawing',
      label: 'Base views project visible edges',
      pass:
        generated.viewStats.length === 3 &&
        generated.viewStats.every((view) => view.visibleEdges > 0),
      expected: '3 views, each with visible edges',
      actual: generated.viewStats.map((view) => view.visibleEdges).join('/'),
      detail: 'front/top/side projection of the 50×30×10 model',
    }),
    booleanCheck({
      id: 'drawing.hole-callout',
      harness: 'drawing',
      label: 'Hole callout diameter equals hole feature',
      pass: generated.holes.length === 1 && generated.holes[0].callout.includes('⌀6.00'),
      expected: '⌀6.00 THRU',
      actual: generated.holes[0]?.callout ?? '(no hole row)',
      detail: 'hole table driven by the ⌀6 through-hole feature',
    }),
  ];
}

/** Analytic overlap volume of two axis-aligned boxes (interference). */
export function boxOverlapVolume(
  a: { min: [number, number, number]; max: [number, number, number] },
  b: { min: [number, number, number]; max: [number, number, number] },
): number {
  let volume = 1;
  for (let axis = 0; axis < 3; axis++) {
    const overlap = Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);
    if (overlap <= 0) return 0;
    volume *= overlap;
  }
  return volume;
}

export function assemblyHarness(): CadVerificationCheck[] {
  const joint = {
    id: 'j1',
    name: 'Hinge',
    type: 'revolute' as const,
    parentInstanceId: 'base',
    childInstanceId: 'lid',
    origin: [0, 0, 0] as [number, number, number],
    axis: [0, 1, 0] as [number, number, number],
    offset: {
      translation: [0, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
    },
    values: [120, 0, 0] as [number, number, number],
    limits: [{ min: -45, max: 90, rest: 0 }],
  };
  const clampedHigh = clampJointValues(joint);
  const clampedLow = clampJointValues({ ...joint, values: [-90, 0, 0] });
  const design: CadDesign = {
    version: 1,
    units: 'mm',
    features: [],
    componentDefinitions: [
      { id: 'plate', name: 'Plate', features: [box('p', [40, 20, 4], [0, 0, 2])] },
    ],
    components: [
      {
        id: 'base',
        name: 'Base',
        definitionId: 'plate',
        grounded: true,
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'lid',
        name: 'Lid',
        definitionId: 'plate',
        transform: { translation: [0, 0, 4], rotation: [0, 0, 0] },
      },
      {
        id: 'driven',
        name: 'Driven',
        definitionId: 'plate',
        transform: { translation: [50, 0, 0], rotation: [0, 0, 0] },
      },
    ],
    joints: [
      { ...joint, values: [30, 0, 0] },
      {
        ...joint,
        id: 'j2',
        name: 'Driven hinge',
        childInstanceId: 'driven',
        values: [0, 0, 0],
        limits: [{ min: -180, max: 180, rest: 0 }],
      },
    ],
    motionLinks: [{ id: 'link', driverJointId: 'j1', drivenJointId: 'j2', ratio: -2, offset: 10 }],
  };
  const evaluation = evaluateAssembly(design);
  const driven = evaluation.joints.find((state) => state.joint.id === 'j2');
  const overlap = boxOverlapVolume(
    { min: [-20, -10, 0], max: [20, 10, 4] },
    { min: [0, -10, 2], max: [40, 10, 6] },
  );
  return [
    booleanCheck({
      id: 'assembly.joint-limits',
      harness: 'assembly',
      label: 'Revolute joint clamps to its range at both ends',
      pass:
        clampedHigh.values[0] === 90 &&
        clampedHigh.clamped &&
        clampedLow.values[0] === -45 &&
        clampedLow.clamped,
      expected: '120°→90°, −90°→−45° (range −45…90)',
      actual: `120°→${clampedHigh.values[0]}°, −90°→${clampedLow.values[0]}°`,
      detail: 'joint limit clamping, exact',
    }),
    numericCheck({
      id: 'assembly.motion-link',
      harness: 'assembly',
      label: 'Motion link drives driven joint by ratio + offset',
      expected: -50,
      actual: driven?.values[0] ?? Number.NaN,
      relTol: 1e-9,
      detail: 'driver 30° × ratio −2 + offset 10° = −50°',
    }),
    numericCheck({
      id: 'assembly.interference-volume',
      harness: 'assembly',
      label: 'Interference volume of overlapping plates',
      expected: 20 * 20 * 2,
      actual: overlap,
      relTol: 1e-9,
      detail: 'analytic overlap 20×20×2 mm; kernel compound check in cad-smoke',
    }),
  ];
}

export function sketchSolverHarness(): CadVerificationCheck[] {
  const design = defaultCadDesign();
  const sketch = design.features[0];
  if (sketch.kind !== 'sketch') throw new Error('default design sketch missing');
  const widened = (sketch.constraints ?? []).map((constraint) =>
    constraint.id === 'c9' && 'value' in constraint ? { ...constraint, value: 80 } : constraint,
  );
  const solved = solveSketch(sketch.entities, widened);
  const bottom = solved.entities[0];
  const width = bottom.type === 'line' ? bottom.x2 - bottom.x1 : Number.NaN;
  return [
    booleanCheck({
      id: 'sketch-solver.fully-constrained',
      harness: 'sketch-solver',
      label: 'Rectangle constraint set fully constrains',
      pass: solved.solved && solved.status === 'fully-constrained' && solved.dof === 0,
      expected: 'solved, fully-constrained, DOF 0',
      actual: `${solved.status}, DOF ${solved.dof}, residual ${solved.residualNorm.toExponential(2)}`,
      detail: 'default rectangle constraint set (cad-solver-smoke)',
    }),
    numericCheck({
      id: 'sketch-solver.driving-dimension',
      harness: 'sketch-solver',
      label: 'Driving width dimension solves to 80 mm',
      expected: 80,
      actual: width,
      relTol: 1e-6,
      detail: 'width dimension 50→80 drives the bottom edge endpoints',
    }),
  ];
}

/** All kernel-free harnesses, in catalogue order. */
export function runPureVerification(harnesses?: CadHarnessId[]): CadVerificationCheck[] {
  const wanted = (id: CadHarnessId) => !harnesses || harnesses.includes(id);
  const checks: CadVerificationCheck[] = [];
  if (wanted('assembly')) checks.push(...assemblyHarness());
  if (wanted('sheet-metal')) checks.push(...sheetMetalHarness());
  if (wanted('simulation')) checks.push(...simulationHarness());
  if (wanted('cam')) checks.push(...camHarness());
  if (wanted('drawing')) checks.push(...drawingHarness());
  if (wanted('sketch-solver')) checks.push(...sketchSolverHarness());
  return checks;
}

export function verificationReport(
  checks: CadVerificationCheck[],
  kernelAvailable: boolean,
): CadVerificationReport {
  const passed = checks.filter((check) => check.pass).length;
  return {
    checks,
    summary: {
      total: checks.length,
      passed,
      failed: checks.length - passed,
      kernelAvailable,
      ranAt: new Date().toISOString(),
    },
  };
}

export function verificationCatalogue() {
  return {
    harnesses: CAD_HARNESSES,
    fixtures: CAD_FIXTURES.map((fixture) => ({
      id: fixture.id,
      name: fixture.name,
      reference: fixture.reference,
      relTol: fixture.relTol,
      derivation: fixture.derivation,
    })),
    featureMatrix: CAD_FEATURE_MATRIX.map((entry) => ({
      kind: entry.kind,
      expectedVolume: round(entry.expectedVolume),
      relTol: entry.relTol,
      derivation: entry.derivation,
    })),
  };
}
