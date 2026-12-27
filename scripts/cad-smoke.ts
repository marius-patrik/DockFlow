/**
 * CAD slice 1 smoke: OCCT kernel recompute (rectangle + circle cut),
 * mass properties vs analytic values, STEP export → import round-trip,
 * MCP tool projection includes dockflow_cad_*.
 * Run: bun run scripts/cad-smoke.ts
 */
import { type CadDesign, type CadRecomputeResult, defaultCadDesign } from '../src/lib/cad-types';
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
