/** Part 2 of 2 — split from ../verification.ts; entry re-exports all parts. */
import type {
  CadCamSetup,
  CadDesign,
  CadMassProperties,
  CadRecomputeResult,
  CadSimulationStudy,
} from '../../cad-types';
import { defaultCadDesign } from '../../cad-types';
import { bendAllowance } from '../bend-allowance';
import { bendDeduction } from '../bend-deduction';
import { generateCamToolpaths } from '../cam';
import { clampJointValues } from '../clamp-joint-values';
import { createDefaultDrawing, generateDrawing } from '../drawings';
import { evaluateAssembly } from '../evaluate-assembly';
import { findMaterial } from '../find-material';
import { PHYSICAL_MATERIAL_LIBRARY } from '../materials';
import { sheetMetalFlatPattern } from '../sheet-metal-flat-pattern';
import { simulateCamToolpaths } from '../simulate-cam-toolpaths';
import { solveSimulation } from '../simulation';
import { solveSketch } from '../solve-sketch';
import type {
  CadFeatureMatrixEntry,
  CadHarnessId,
  CadVerificationCheck,
  CadVerificationReport,
} from './part-01';
import {
  booleanCheck,
  box,
  CAD_FEATURE_MATRIX,
  CAD_FIXTURES,
  CAD_HARNESSES,
  designOf,
  numericCheck,
  round,
  trayBlankArea,
  trayDeveloped,
} from './part-01';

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
  const pattern = sheetMetalFlatPattern(CAD_FIXTURES[3]!.design);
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

export const boxMesh = (size: [number, number, number]) => {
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
  const quads: Array<[number, number, number, number]> = [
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
  const texts = (generated.sheets[0]?.primitives ?? [])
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
      pass: generated.holes.length === 1 && generated.holes[0]!.callout.includes('⌀6.00'),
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
    const overlap =
      Math.min(a.max[axis] ?? 0, b.max[axis] ?? 0) - Math.max(a.min[axis] ?? 0, b.min[axis] ?? 0);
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
  const sketch = design.features[0]!;
  if (sketch.kind !== 'sketch') throw new Error('default design sketch missing');
  const widened = (sketch.constraints ?? []).map((constraint) =>
    constraint.id === 'c9' && 'value' in constraint ? { ...constraint, value: 80 } : constraint,
  );
  const solved = solveSketch(sketch.entities, widened);
  const bottom = solved.entities[0]!;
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
