/**
 * CAD slice 2 smoke: sketch constraint solver harness — constraint sets
 * with known solutions, DOF/redundant/conflict classification, driving
 * dimensions, drag target, dimension-driven recompute volume, MCP tool.
 * Run: bun run .dev/scripts/cad-solver-smoke.ts
 */

import { solveSketch } from '../../packages/client/src/lib/cad/solve-sketch';
import type {
  CadConstraint,
  CadDesign,
  CadSketchEntity,
} from '../../packages/client/src/lib/cad-types';
import { defaultCadDesign } from '../../packages/client/src/lib/cad-types';
import { cadKernelInstalled } from '../../packages/server/src/cad-kernel-installed';
import { callCadKernel } from '../../packages/server/src/call-cad-kernel';
import { buildToolRegistry } from '../../packages/server/src/mcp/build-tool-registry';
import { appRouter } from '../../packages/server/src/trpc';

let failures = 0;
function check(label: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'} ${label}${detail ? ` ${detail}` : ''}`);
  if (!condition) failures++;
}
const near = (a: number, b: number, tolerance = 1e-6) => Math.abs(a - b) < tolerance;

// Fully constrained rectangle; width dimension 50 -> 80 drives geometry.
const design = defaultCadDesign();
const sketch = design.features[0]!;
if (sketch.kind !== 'sketch') throw new Error('default design sketch missing');
const widened = (sketch.constraints ?? []).map((c) =>
  c.id === 'c9' && 'value' in c ? { ...c, value: 80 } : c,
);
const rectangle = solveSketch(sketch.entities, widened);
check('rectangle solved', rectangle.solved && rectangle.residualNorm < 1e-9);
check(
  'rectangle fully constrained',
  rectangle.status === 'fully-constrained' && rectangle.dof === 0,
);
const bottom = rectangle.entities[0]!;
check(
  'driving dimension moves geometry',
  bottom.type === 'line' && near(bottom.x1, -25) && near(bottom.x2, 55),
);

// Redundant: duplicate horizontal on the fully constrained rectangle.
const redundant = solveSketch(sketch.entities, [
  ...(sketch.constraints ?? []),
  { id: 'dup', kind: 'horizontal', entity: 0 },
]);
check(
  'redundant reported, sketch still solves',
  redundant.solved && redundant.status === 'redundant',
);
check('redundant set named', redundant.redundantConstraintIds.includes('dup'));

// Conflicting: two different lengths for the same line.
const conflicting = solveSketch(sketch.entities, [
  ...(sketch.constraints ?? []),
  { id: 'bad', kind: 'length', entity: 0, value: 99 },
]);
check('conflict blocks solve', !conflicting.solved && conflicting.status === 'conflicting');
check('conflicting set named', conflicting.conflictingConstraintIds.length > 0);

// Under-constrained diagnostics: one free line has 4 DOF, entity listed.
const free = solveSketch([{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 3 }], []);
check('free line DOF', free.dof === 4 && free.status === 'under-constrained');
check('unconstrained entity listed', free.unconstrainedEntities.includes(0));

// Constraint vocabulary on a perturbed set with a known solution:
// line tangent to a fixed circle, second line perpendicular + equal,
// point on object, midpoint, concentric circles, symmetry, angle.
const entities: CadSketchEntity[] = [
  { type: 'circle', cx: 1, cy: -1, r: 8 },
  { type: 'line', x1: -20, y1: 12, x2: 20, y2: 9 },
  { type: 'line', x1: 30, y1: 0, x2: 33, y2: 25 },
  { type: 'circle', cx: 5, cy: 5, r: 3 },
];
const constraints: CadConstraint[] = [
  { id: 'fix', kind: 'fix', point: { entity: 0, point: 'center' }, x: 0, y: 0 },
  { id: 'dia', kind: 'diameter', entity: 0, value: 20 },
  { id: 'tan', kind: 'tangent', a: 1, b: 0 },
  { id: 'hor', kind: 'horizontal', entity: 1 },
  { id: 'perp', kind: 'perpendicular', a: 1, b: 2 },
  { id: 'eq', kind: 'equal', a: 1, b: 2 },
  { id: 'len', kind: 'length', entity: 1, value: 40 },
  { id: 'conc', kind: 'concentric', a: 0, b: 3 },
  { id: 'rad', kind: 'radius', entity: 3, value: 4 },
  {
    id: 'driven',
    kind: 'distance',
    a: { entity: 1, point: 'start' },
    b: { entity: 1, point: 'end' },
    value: 0,
    driven: true,
  },
];
const vocabulary = solveSketch(entities, constraints);
check(
  'tangent/perpendicular/equal/concentric solve',
  vocabulary.solved,
  `(${vocabulary.residualNorm})`,
);
const tangentLine = vocabulary.entities[1]!;
check(
  'tangent line rests on circle',
  tangentLine.type === 'line' && near(Math.abs(tangentLine.y1), 10, 1e-5),
  tangentLine.type === 'line' ? `(${tangentLine.y1})` : '',
);
const drivenValue = vocabulary.dimensionValues.find((d) => d.id === 'driven')?.value ?? 0;
check('driven dimension measures geometry', near(drivenValue, 40, 1e-5), `(${drivenValue})`);

// Coincident + midpoint + point-on-object + symmetry + collinear + angle.
const chain: CadSketchEntity[] = [
  { type: 'line', x1: 0, y1: 0, x2: 10, y2: 1 },
  { type: 'line', x1: 12, y1: 2, x2: 20, y2: 3 },
  { type: 'line', x1: -5, y1: 8, x2: 5, y2: 9 },
];
const chainConstraints: CadConstraint[] = [
  {
    id: 'coin',
    kind: 'coincident',
    a: { entity: 0, point: 'end' },
    b: { entity: 1, point: 'start' },
  },
  { id: 'col', kind: 'collinear', a: 0, b: 1 },
  { id: 'fix0', kind: 'fix', point: { entity: 0, point: 'start' }, x: 0, y: 0 },
  { id: 'hor0', kind: 'horizontal', entity: 0 },
  {
    id: 'dx',
    kind: 'distanceX',
    a: { entity: 0, point: 'start' },
    b: { entity: 1, point: 'end' },
    value: 30,
  },
  {
    id: 'dy',
    kind: 'distanceY',
    a: { entity: 0, point: 'start' },
    b: { entity: 1, point: 'end' },
    value: 0,
  },
  { id: 'mid', kind: 'midpoint', point: { entity: 2, point: 'mid' }, entity: 0 },
  { id: 'on', kind: 'pointOnObject', point: { entity: 2, point: 'start' }, entity: 0 },
  { id: 'pld', kind: 'pointLineDistance', point: { entity: 2, point: 'end' }, entity: 0, value: 0 },
];
const chained = solveSketch(chain, chainConstraints);
check(
  'coincident/collinear/midpoint/point-on-object solve',
  chained.solved,
  `(${chained.residualNorm})`,
);
const chainEnd = chained.entities[1]!;
check(
  'distanceX/Y dimensions land',
  chainEnd.type === 'line' && near(chainEnd.x2, 30, 1e-5) && near(chainEnd.y2, 0, 1e-5),
);

// Symmetry about a vertical axis + angle dimension.
const symmetric = solveSketch(
  [
    { type: 'line', x1: 0, y1: -10, x2: 0, y2: 10 },
    { type: 'line', x1: -8, y1: 3, x2: -2, y2: 5 },
    { type: 'line', x1: 3, y1: 4, x2: 9, y2: 6 },
  ],
  [
    { id: 'axis', kind: 'vertical', entity: 0 },
    { id: 'fixaxis', kind: 'fix', point: { entity: 0, point: 'start' }, x: 0, y: -10 },
    {
      id: 'sym',
      kind: 'symmetry',
      a: { entity: 1, point: 'start' },
      b: { entity: 2, point: 'end' },
      axis: 0,
    },
    { id: 'ang', kind: 'angle', a: 0, b: 1, value: 90 },
  ],
);
check('symmetry + angle solve', symmetric.solved, `(${symmetric.residualNorm})`);

// Drag: under-constrained endpoint follows the cursor target while a
// horizontal constraint is preserved.
const dragged = solveSketch(
  [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }],
  [{ id: 'h', kind: 'horizontal', entity: 0 }],
  { point: { entity: 0, point: 'end' }, x: 25, y: 8 },
);
const draggedLine = dragged.entities[0]!;
check(
  'drag follows cursor, constraint preserved',
  draggedLine.type === 'line' &&
    near(draggedLine.x2, 25, 1e-4) &&
    near(draggedLine.y1, draggedLine.y2, 1e-6),
  draggedLine.type === 'line' ? `(${draggedLine.x2},${draggedLine.y2})` : '',
);

// Dimension-driven solid: width 80 x height 30 x depth 10 = 24000 mm3.
if (cadKernelInstalled()) {
  const drivenDesign: CadDesign = {
    ...design,
    features: design.features.map((f) =>
      f.kind === 'sketch' ? { ...f, constraints: widened } : f,
    ),
  };
  const solvedSketch = solveSketch(sketch.entities, widened);
  const recomputed = await callCadKernel<{ mass: { volume: number } }>({
    op: 'recompute',
    design: {
      ...drivenDesign,
      features: drivenDesign.features.map((f) =>
        f.kind === 'sketch' ? { ...f, entities: solvedSketch.entities } : f,
      ),
    },
  });
  check(
    'dimension-driven volume',
    near(recomputed.mass.volume, 24000, 1e-4),
    `(${recomputed.mass.volume})`,
  );
} else {
  console.log('skip kernel volume check: OCCT not installed');
}

// MCP projection includes the solver.
const tools = buildToolRegistry(appRouter).map((tool) => tool.name);
check('mcp tool dockflow_cad_solveSketch', tools.includes('dockflow_cad_solveSketch'));

if (failures > 0) {
  console.error(`cad solver smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('cad solver smoke: all ok');
process.exit(0);
