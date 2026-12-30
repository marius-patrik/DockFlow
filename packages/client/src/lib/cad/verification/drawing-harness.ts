import { type CadRecomputeResult, defaultCadDesign } from '../../cad-types';
import { createDefaultDrawing, generateDrawing } from '../drawings';
import { booleanCheck } from './boolean-check';
import { boxMesh } from './box-mesh';
import type { CadVerificationCheck } from './verification-fixtures';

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
