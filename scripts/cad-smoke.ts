/**
 * CAD slices 1+3 smoke: OCCT kernel recompute (rectangle + circle cut),
 * mass properties vs analytic values, STEP export → import round-trip,
 * MCP tool projection includes dockflow_cad_*.
 * Run: bun run scripts/cad-smoke.ts
 */

import { evaluateCadExpression } from '../src/lib/cad/evaluate-cad-expression';
import { resolveDesignParameters } from '../src/lib/cad/resolve-design-parameters';
import {
  type CadDesign,
  type CadFeature,
  type CadRecomputeResult,
  defaultCadDesign,
} from '../src/lib/cad-types';
import { cadKernelInstalled, callCadKernel } from '../src/server/cad-kernel';
import { buildToolRegistry } from '../src/server/mcp/build-tool-registry';
import { appRouter } from '../src/server/trpc';

let failures = 0;
function check(label: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'} ${label}${detail ? ` ${detail}` : ''}`);
  if (!condition) failures++;
}

if (!cadKernelInstalled()) {
  console.log('skip cad smoke: OCCT kernel not installed (~/workspace/tools/cad-venv)');
  process.exit(0);
}

const health = await callCadKernel<{ kernel: string }>({ op: 'health' });
check('kernel health', health.kernel === 'occt');

// Default design: 50x30 rectangle extruded 10mm -> 15000 mm3, 4600 mm2.
const design = defaultCadDesign();
const result = await callCadKernel<CadRecomputeResult>({ op: 'recompute', design });
check('mesh triangles', result.mesh.indices.length === 36, `(${result.mesh.indices.length})`);
check('volume analytic', Math.abs(result.mass.volume - 15000) < 1e-6, `(${result.mass.volume})`);
check('area analytic', Math.abs(result.mass.area - 4600) < 1e-6, `(${result.mass.area})`);
check(
  'centroid',
  Math.abs(result.mass.centroid[2] - 5) < 1e-9,
  `(${result.mass.centroid.join(',')})`,
);

// Circle sketch extrude + rectangle cut: cylinder r=20 h=10 minus box.
const cutDesign: CadDesign = {
  version: 1,
  units: 'mm',
  features: [
    {
      id: 's1',
      kind: 'sketch',
      name: 'Sketch1',
      plane: 'XY',
      entities: [{ type: 'circle', cx: 0, cy: 0, r: 20 }],
    },
    { id: 'e1', kind: 'extrude', name: 'Extrude1', sketchId: 's1', depth: 10, operation: 'new' },
    {
      id: 's2',
      kind: 'sketch',
      name: 'Sketch2',
      plane: 'XY',
      entities: [
        { type: 'line', x1: -5, y1: -5, x2: 5, y2: -5 },
        { type: 'line', x1: 5, y1: -5, x2: 5, y2: 5 },
        { type: 'line', x1: 5, y1: 5, x2: -5, y2: 5 },
        { type: 'line', x1: -5, y1: 5, x2: -5, y2: -5 },
      ],
    },
    { id: 'e2', kind: 'extrude', name: 'Cut1', sketchId: 's2', depth: 10, operation: 'cut' },
  ],
};
const cut = await callCadKernel<CadRecomputeResult>({ op: 'recompute', design: cutDesign });
const expectedCut = Math.PI * 400 * 10 - 1000;
check(
  'circle extrude minus cut volume',
  Math.abs(cut.mass.volume - expectedCut) < 1e-4,
  `(${cut.mass.volume} vs ${expectedCut})`,
);

// STEP round-trip preserves volume.
const exported = await callCadKernel<{ dataBase64: string }>({ op: 'exportStep', design });
check('step export bytes', exported.dataBase64.length > 1000);
const imported = await callCadKernel<CadRecomputeResult>({
  op: 'importStep',
  dataBase64: exported.dataBase64,
});
check(
  'step round-trip volume',
  Math.abs(imported.mass.volume - 15000) < 1e-4,
  `(${imported.mass.volume})`,
);

// Open profile is a named kernel error, not a crash.
let openError = '';
try {
  await callCadKernel({
    op: 'recompute',
    design: {
      version: 1,
      units: 'mm',
      features: [
        {
          id: 's',
          kind: 'sketch',
          name: 'S',
          plane: 'XY',
          entities: [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }],
        },
        { id: 'e', kind: 'extrude', name: 'E', sketchId: 's', depth: 5, operation: 'new' },
      ],
    },
  });
} catch (error) {
  openError = error instanceof Error ? error.message : String(error);
}
check('open profile error', openError.includes('not closed'), `(${openError})`);

// Slice 3 solid core: primitives, dress-up, hole, mirror, patterns,
// scale/move, revolve, extrude extents — analytic volumes throughout.
const boxFeature: CadFeature = {
  id: 'box',
  kind: 'primitive',
  name: 'Box',
  shape: 'box',
  size: [50, 30, 10],
  origin: [0, 0, 5],
  operation: 'new',
};
async function volumeOf(features: CadFeature[]): Promise<CadRecomputeResult> {
  const result = await callCadKernel<Pick<CadRecomputeResult, 'mass' | 'featureStates'>>({
    op: 'recompute',
    massOnly: true,
    design: { version: 1, units: 'mm', features },
  });
  return result as CadRecomputeResult;
}
function expectVolume(label: string, actual: number, expected: number) {
  check(label, Math.abs(actual - expected) < 1e-3, `(${actual} vs ${expected})`);
}

const prim = await volumeOf([
  { ...boxFeature, id: 'cyl', shape: 'cylinder', size: [10, 20, 0], origin: [0, 0, 0] },
]);
expectVolume('cylinder primitive', prim.mass.volume, Math.PI * 100 * 20);
const sphere = await volumeOf([
  { ...boxFeature, id: 'sph', shape: 'sphere', size: [10, 0, 0], origin: [0, 0, 0] },
]);
expectVolume('sphere primitive', sphere.mass.volume, (4 / 3) * Math.PI * 1000);
const torus = await volumeOf([
  { ...boxFeature, id: 'tor', shape: 'torus', size: [20, 5, 0], origin: [0, 0, 0] },
]);
expectVolume('torus primitive', torus.mass.volume, 2 * Math.PI ** 2 * 20 * 25);
const cone = await volumeOf([
  { ...boxFeature, id: 'cone', shape: 'cone', size: [10, 0, 30], origin: [0, 0, 0] },
]);
expectVolume('cone primitive', cone.mass.volume, (Math.PI * 100 * 30) / 3);

const filleted = await volumeOf([
  boxFeature,
  { id: 'f', kind: 'fillet', name: 'Fillet', radius: 2, edges: 'vertical' },
]);
expectVolume('fillet vertical edges', filleted.mass.volume, 15000 - 4 * (4 - Math.PI) * 10);
const chamfered = await volumeOf([
  boxFeature,
  { id: 'c', kind: 'chamfer', name: 'Chamfer', distance: 2, edges: 'vertical' },
]);
expectVolume('chamfer vertical edges', chamfered.mass.volume, 15000 - 80);
const shelled = await volumeOf([
  boxFeature,
  { id: 's', kind: 'shell', name: 'Shell', thickness: 2, openFaces: 'top' },
]);
expectVolume('shell open top', shelled.mass.volume, 5432);
const holed = await volumeOf([
  boxFeature,
  {
    id: 'h',
    kind: 'hole',
    name: 'Hole',
    position: [0, 0],
    diameter: 6,
    depth: 10,
    throughAll: true,
    holeType: 'counterbore',
    counterboreDiameter: 12,
    counterboreDepth: 3,
  },
]);
expectVolume('counterbore hole', holed.mass.volume, 15000 - (Math.PI * 9 * 10 + Math.PI * 27 * 3));
const mirrored = await volumeOf([
  boxFeature,
  { id: 'm', kind: 'mirror', name: 'Mirror', plane: 'YZ', offset: 30, operation: 'join' },
]);
expectVolume('mirror join', mirrored.mass.volume, 30000);
const patterned = await volumeOf([
  { ...boxFeature, size: [10, 10, 10], origin: [0, 0, 0] },
  {
    id: 'p',
    kind: 'pattern',
    name: 'Pattern',
    patternType: 'rectangular',
    counts: [3, 2, 1],
    spacing: [20, 20, 0],
    suppressedInstances: [1],
  },
]);
expectVolume('rectangular pattern + suppressed instance', patterned.mass.volume, 5000);
const circular = await volumeOf([
  { ...boxFeature, size: [10, 10, 10], origin: [30, 0, 0] },
  {
    id: 'p',
    kind: 'pattern',
    name: 'Pattern',
    patternType: 'circular',
    count: 4,
    totalAngle: 360,
    axis: 'z',
  },
]);
expectVolume('circular pattern', circular.mass.volume, 4000);
const scaled = await volumeOf([
  boxFeature,
  { id: 's', kind: 'scale', name: 'Scale', factors: [2, 1, 0.5], origin: [0, 0, 0] },
]);
expectVolume('non-uniform scale', scaled.mass.volume, 15000);
check(
  'inertia analytic',
  Math.abs(result.mass.inertia[0] - 1250000) < 1e-3 &&
    Math.abs(result.mass.inertia[2] - 4250000) < 1e-3,
  `(${result.mass.inertia.join(',')})`,
);

// Failing dress-up is a feature state; the body keeps its previous shape.
const failed = await volumeOf([
  boxFeature,
  { id: 'f', kind: 'fillet', name: 'Fillet', radius: 100, edges: 'all' },
]);
expectVolume('failed fillet keeps body', failed.mass.volume, 15000);
check(
  'failed fillet state',
  failed.featureStates.some((f) => f.featureId === 'f' && f.status === 'error'),
);
// Suppressed features are skipped and reported.
const suppressed = await volumeOf([
  boxFeature,
  { id: 'f', kind: 'fillet', name: 'Fillet', radius: 2, edges: 'all', suppressed: true },
]);
expectVolume('suppressed fillet', suppressed.mass.volume, 15000);

// Parameters + expressions resolve before recompute.
check(
  'expression evaluator',
  evaluateCadExpression('wall * 2 + sin(90)', new Map([['wall', 3]])) === 7,
);
const resolved = resolveDesignParameters({
  version: 1,
  units: 'mm',
  parameters: [
    { name: 'wall', value: 2 },
    { name: 'depth', value: 0, expression: 'wall * 5' },
  ],
  features: [
    {
      id: 'e',
      kind: 'extrude',
      name: 'E',
      sketchId: 's',
      depth: 1,
      operation: 'new',
      expressions: { depth: 'depth + 1' },
    },
  ],
});
const resolvedExtrude = resolved.features[0];
check(
  'parameter expression drives feature field',
  resolvedExtrude.kind === 'extrude' && resolvedExtrude.depth === 11,
);

// MCP projection: cad procedures are tools.
const tools = buildToolRegistry(appRouter).map((tool) => tool.name);
for (const name of [
  'dockflow_cad_recompute',
  'dockflow_cad_exportStep',
  'dockflow_cad_importStep',
  'dockflow_cad_create',
]) {
  check(`mcp tool ${name}`, tools.includes(name));
}

if (failures > 0) {
  console.error(`cad smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('cad smoke: all ok');
// The warm kernel worker would otherwise hold the event loop open.
process.exit(0);
