/** Part 1 of 2 — split from ../verification.ts; entry re-exports all parts. */
import type { CadDesign, CadFeature, CadMassProperties } from '../../cad-types';
import { bendAllowance } from '../bend-allowance';
import { DEFAULT_SHEET_METAL_RULE } from '../sheet-metal';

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

export const round = (value: number) => Math.round(value * 1e6) / 1e6;

export function numericCheck(input: {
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

export function booleanCheck(input: {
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

export const box = (
  id: string,
  size: [number, number, number],
  origin: [number, number, number],
  operation: 'new' | 'join' = 'new',
): CadFeature => ({ id, kind: 'primitive', name: id, shape: 'box', size, origin, operation });

export const rectSketch = (id: string, width: number, height: number): CadFeature => ({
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

export const designOf = (features: CadFeature[], extra: Partial<CadDesign> = {}): CadDesign => ({
  version: 1,
  units: 'mm',
  features,
  ...extra,
});

// L-bracket: base plate 60×40×6 + wall 60×6×34 standing on its back edge.
export const bracketVolume = 60 * 40 * 6 + 60 * 6 * 34;
export const bracketArea =
  2 * (60 * 40 + 60 * 6 + 40 * 6) + 2 * (60 * 6 + 60 * 34 + 6 * 34) - 2 * 60 * 6;
// Housing: 80×60×40 box shelled 3 mm, top open (cavity 74×54×37).
export const housingVolume = 80 * 60 * 40 - 74 * 54 * 37;
export const housingArea =
  80 * 60 + 2 * (80 * 40 + 60 * 40) + (80 * 60 - 74 * 54) + 74 * 54 + 2 * (74 * 37 + 54 * 37);
// Gear blank: cylinder r30 h12 with ⌀10 through bore.
export const gearVolume = Math.PI * (30 * 30 - 5 * 5) * 12;
export const gearArea =
  2 * Math.PI * 30 * 12 + 2 * Math.PI * (30 * 30 - 5 * 5) + 2 * Math.PI * 5 * 12;
// Sheet-metal tray: 100×60 base, 20 mm north edge flange, steel 2 mm rule.
// Reference volume is the developed blank × thickness; the bend region
// makes the folded solid differ slightly, stated in relTol (1%).
export const trayDeveloped = bendAllowance(90, 2, 2, 0.44) + 20 - 2 - (2 + 2);
export const trayBlankArea = 100 * (60 + trayDeveloped);

export const CAD_FIXTURES: [CadFixture, ...CadFixture[]] = [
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
    derivation: 'developed blank (bend allowance, K=0.44) × 2 mm; composite base+wall centroid',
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
    const expected = fixture.reference.centroid[index] ?? 0;
    const actual = mass.centroid[index] ?? 0;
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
  const span = (mass: CadMassProperties, axis: number) =>
    (mass.bbox.max[axis] ?? 0) - (mass.bbox.min[axis] ?? 0);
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

export const primitive = (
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
    design: CAD_FIXTURES[1]!.design,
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
