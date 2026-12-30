/**
 * CAD slices 1+3+4 smoke: OCCT kernel recompute (rectangle + circle cut),
 * mass properties vs analytic values, STEP export → import round-trip,
 * MCP tool projection includes dockflow_cad_*.
 * Run: bun run .dev/scripts/cad-smoke.ts
 */

import { HIGH_CONTRAST_VIEWPORT } from '../../packages/client/src/lib/cad/accessibility';
import { accessibleCadTree } from '../../packages/client/src/lib/cad/accessible-cad-tree';
import { applyCadHistory } from '../../packages/client/src/lib/cad/apply-cad-history';
import { autoDimension } from '../../packages/client/src/lib/cad/auto-dimension';
import { bendAllowance } from '../../packages/client/src/lib/cad/bend-allowance';
import { cadAnnouncement } from '../../packages/client/src/lib/cad/cad-announcement';
import { cadBindingConflicts } from '../../packages/client/src/lib/cad/cad-binding-conflicts';
import { cadCollabRoleFor } from '../../packages/client/src/lib/cad/cad-collab-role-for';
import { cadDesignContentHash } from '../../packages/client/src/lib/cad/cad-design-content-hash';
import { cadDesignFromTemplate } from '../../packages/client/src/lib/cad/cad-design-from-template';
import { cadDesignThumbnailSvg } from '../../packages/client/src/lib/cad/cad-design-thumbnail-svg';
import { cadLinkVerdict } from '../../packages/client/src/lib/cad/cad-link-verdict';
import { cadRecoveryOffer } from '../../packages/client/src/lib/cad/cad-recovery-offer';
import { cadReferenceStatus } from '../../packages/client/src/lib/cad/cad-reference-status';
import { cadRolePermissions } from '../../packages/client/src/lib/cad/cad-role-permissions';
import { cadWhereUsed } from '../../packages/client/src/lib/cad/cad-where-used';
import { calibrateCanvas } from '../../packages/client/src/lib/cad/calibrate-canvas';
import { generateCamToolpaths } from '../../packages/client/src/lib/cad/cam';
import {
  additiveBuild,
  cuttingToolpath,
  inspectionDeviation,
  nestParts,
  stockVerification,
} from '../../packages/client/src/lib/cad/cam-additive';
import { colourMapLegend } from '../../packages/client/src/lib/cad/colour-map-legend';
import { componentFromBody } from '../../packages/client/src/lib/cad/component-from-body';
import { componentOriginPlanes } from '../../packages/client/src/lib/cad/component-origin-planes';
import { configurationsFromCsv } from '../../packages/client/src/lib/cad/configurations-from-csv';
import { configurationsToCsv } from '../../packages/client/src/lib/cad/configurations-to-csv';
import { constraintGlyphs } from '../../packages/client/src/lib/cad/constraint-glyphs';
import { continuityReport } from '../../packages/client/src/lib/cad/continuity-report';
import { convertDirectToParametric } from '../../packages/client/src/lib/cad/convert-direct-to-parametric';
import { coolingStudy } from '../../packages/client/src/lib/cad/cooling-study';
import { copyMaterialToCustom } from '../../packages/client/src/lib/cad/copy-material-to-custom';
import { createRigidGroup } from '../../packages/client/src/lib/cad/create-rigid-group';
import { defaultCadViewport } from '../../packages/client/src/lib/cad/default-cad-viewport';
import { defaultRenderScene } from '../../packages/client/src/lib/cad/default-render-scene';
import { defaultStoryboard } from '../../packages/client/src/lib/cad/default-storyboard';
import { deleteFeatureWithHealing } from '../../packages/client/src/lib/cad/delete-feature-with-healing';
import { deletePreview } from '../../packages/client/src/lib/cad/delete-preview';
import { diffCadDesigns } from '../../packages/client/src/lib/cad/diff-cad-designs';
import { dimensionFromExpression } from '../../packages/client/src/lib/cad/dimension-from-expression';
import { CAD_TEMPLATES } from '../../packages/client/src/lib/cad/documents';
import { formatCadLength } from '../../packages/client/src/lib/cad/documents-format-cad-length';
import { drawingSheetToSvg } from '../../packages/client/src/lib/cad/drawing-sheet-to-svg';
import { drawingToDxf } from '../../packages/client/src/lib/cad/drawing-to-dxf';
import { drawingToPdf } from '../../packages/client/src/lib/cad/drawing-to-pdf';
import {
  createDefaultDrawing,
  generateDrawing,
  verifyPrintScale,
} from '../../packages/client/src/lib/cad/drawings';
import { ecadExchange } from '../../packages/client/src/lib/cad/ecad-exchange';
import { emptyCadCollaboration } from '../../packages/client/src/lib/cad/empty-cad-collaboration';
import { enclosureFit } from '../../packages/client/src/lib/cad/enclosure-fit';
import { evaluateAssembly } from '../../packages/client/src/lib/cad/evaluate-assembly';
import { evaluateCadExpression } from '../../packages/client/src/lib/cad/evaluate-cad-expression';
import { explodeSketchText } from '../../packages/client/src/lib/cad/explode-sketch-text';
import {
  bodiesToStlBinary,
  bomRows,
  bomToCsv,
  type CadExportBody,
} from '../../packages/client/src/lib/cad/export';
import { extractCadMentions } from '../../packages/client/src/lib/cad/extract-cad-mentions';
import { findMaterial } from '../../packages/client/src/lib/cad/find-material';
import { formPrimitive, resolveForm, validateForm } from '../../packages/client/src/lib/cad/form';
import { formatCadCount } from '../../packages/client/src/lib/cad/format-cad-count';
import { formatCadNumber } from '../../packages/client/src/lib/cad/format-cad-number';
import { groundComponent } from '../../packages/client/src/lib/cad/ground-component';
import {
  analyseMesh,
  encodeMeshForFeature,
  healMesh,
  parseDxf,
  parseStl,
  standardPartDesign,
} from '../../packages/client/src/lib/cad/import';
import { importCurvesIntoSketch } from '../../packages/client/src/lib/cad/import-curves-into-sketch';
import { inferConstraints } from '../../packages/client/src/lib/cad/infer-constraints';
import { inspectMesh } from '../../packages/client/src/lib/cad/inspect-mesh';
import { intersectMeshWithSketch } from '../../packages/client/src/lib/cad/intersect-mesh-with-sketch';
import { linkFromBoard } from '../../packages/client/src/lib/cad/link-from-board';
import { lostReferences } from '../../packages/client/src/lib/cad/lost-references';
import { massAnalysis } from '../../packages/client/src/lib/cad/mass-analysis';
import { measureDimensions } from '../../packages/client/src/lib/cad/measure-dimensions';
import { mergeCadDesigns } from '../../packages/client/src/lib/cad/merge-cad-designs';
import { moveRigidGroup } from '../../packages/client/src/lib/cad/move-rigid-group';
import { normalizeCadAccessibility } from '../../packages/client/src/lib/cad/normalize-cad-accessibility';
import { normalizeCadDocumentMeta } from '../../packages/client/src/lib/cad/normalize-cad-document-meta';
import { normalizeCustomisation } from '../../packages/client/src/lib/cad/normalize-customisation';
import { ordinateDimensions } from '../../packages/client/src/lib/cad/ordinate-dimensions';
import { outcomeToFeatures } from '../../packages/client/src/lib/cad/outcome-to-features';
import { outlineFromSketch } from '../../packages/client/src/lib/cad/outline-from-sketch';
import { parametersFromCsv } from '../../packages/client/src/lib/cad/parameters-from-csv';
import { parametersToCsv } from '../../packages/client/src/lib/cad/parameters-to-csv';
import { parseAddInManifest } from '../../packages/client/src/lib/cad/parse-add-in-manifest';
import { parseCadLength } from '../../packages/client/src/lib/cad/parse-cad-length';
import { planCadOfflineSync } from '../../packages/client/src/lib/cad/plan-cad-offline-sync';
import { postProcessCam } from '../../packages/client/src/lib/cad/post-process-cam';
import { projectToSketch } from '../../packages/client/src/lib/cad/project-to-sketch';
import { pullOutlineToBoard } from '../../packages/client/src/lib/cad/pull-outline-to-board';
import { reconcileBodies } from '../../packages/client/src/lib/cad/reconcile-bodies';
import { reorderFeature } from '../../packages/client/src/lib/cad/reorder-feature';
import { resolveAlign } from '../../packages/client/src/lib/cad/resolve-align';
import { resolveAppearance } from '../../packages/client/src/lib/cad/resolve-appearance';
import { resolveChamfer } from '../../packages/client/src/lib/cad/resolve-chamfer';
import { resolveDesignParameters } from '../../packages/client/src/lib/cad/resolve-design-parameters';
import { resolveDraft } from '../../packages/client/src/lib/cad/resolve-draft';
import { resolveFillet } from '../../packages/client/src/lib/cad/resolve-fillet';
import { resolveHolePlan } from '../../packages/client/src/lib/cad/resolve-hole-plan';
import { resolvePattern } from '../../packages/client/src/lib/cad/resolve-pattern';
import { resolveSketchFrame } from '../../packages/client/src/lib/cad/resolve-sketch-frame';
import { resolveSurface } from '../../packages/client/src/lib/cad/resolve-surface';
import { resolveThread } from '../../packages/client/src/lib/cad/resolve-thread';
import { runCadScript } from '../../packages/client/src/lib/cad/run-cad-script';
import { sampleStoryboard } from '../../packages/client/src/lib/cad/sample-storyboard';
import { searchCadLibrary } from '../../packages/client/src/lib/cad/search-cad-library';
import { sectionAnalysis } from '../../packages/client/src/lib/cad/section-analysis';
import { setEntityRole } from '../../packages/client/src/lib/cad/set-entity-role';
import { sheetMetalFlatPattern } from '../../packages/client/src/lib/cad/sheet-metal-flat-pattern';
import { simulateCamToolpaths } from '../../packages/client/src/lib/cad/simulate-cam-toolpaths';
import { solveSimulation } from '../../packages/client/src/lib/cad/simulation';
import {
  buildPolygon,
  buildRectangle,
  buildSlot,
  circularPattern,
  sketchHealth,
} from '../../packages/client/src/lib/cad/sketch-geometry';
import { solveGenerative } from '../../packages/client/src/lib/cad/solve-generative';
import { standardViewPose } from '../../packages/client/src/lib/cad/standard-view-pose';
import { syncLinkedParameters } from '../../packages/client/src/lib/cad/sync-linked-parameters';
import { threadCallout } from '../../packages/client/src/lib/cad/thread-callout';
import { timelineEntries } from '../../packages/client/src/lib/cad/timeline-entries';
import {
  CAD_FEATURE_MATRIX,
  CAD_FIXTURES,
  compareFeatureMatrix,
  compareMassProperties,
  compareStepRoundTrip,
  runPureVerification,
  verificationCatalogue,
} from '../../packages/client/src/lib/cad/verification';
import { viewportContrastCheck } from '../../packages/client/src/lib/cad/viewport-contrast-check';
import {
  type CadDesign,
  type CadFeature,
  type CadMassProperties,
  type CadRecomputeResult,
  defaultCadDesign,
} from '../../packages/client/src/lib/cad-types';
import { emptyBoard } from '../../packages/client/src/lib/kicad/board';
import { cadKernelInstalled } from '../../packages/server/src/cad-kernel-installed';
import { callCadKernel } from '../../packages/server/src/call-cad-kernel';
import { buildToolRegistry } from '../../packages/server/src/mcp/build-tool-registry';
import { publishStoryboard } from '../../packages/server/src/publish-storyboard';
import { renderDesignPng } from '../../packages/server/src/render-design-png';
import { renderTurntable } from '../../packages/server/src/render-turntable';
import { appRouter } from '../../packages/server/src/trpc';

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
  const result = await callCadKernel<
    Pick<CadRecomputeResult, 'mass' | 'featureStates' | 'referenceGeometry'>
  >({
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
const resolvedExtrude = resolved.features[0]!;
check(
  'parameter expression drives feature field',
  resolvedExtrude.kind === 'extrude' && resolvedExtrude.depth === 11,
);

// Slice 4: sweep, loft, coil, pipe, split, extrude taper, revolve symmetric.
const circleSketch: CadFeature = {
  id: 'cs',
  kind: 'sketch',
  name: 'Circle',
  plane: 'XY',
  entities: [{ type: 'circle', cx: 0, cy: 0, r: 5 }],
};
const swept = await volumeOf([
  circleSketch,
  {
    id: 'sw',
    kind: 'sweep',
    name: 'Sweep',
    sketchId: 'cs',
    path: [
      [0, 0, 0],
      [0, 0, 40],
    ],
    operation: 'new',
  },
]);
expectVolume('sweep straight', swept.mass.volume, Math.PI * 25 * 40);
const rectSketch: CadFeature = {
  id: 'rs',
  kind: 'sketch',
  name: 'Rect',
  plane: 'XY',
  entities: [
    { type: 'line', x1: -10, y1: -10, x2: 10, y2: -10 },
    { type: 'line', x1: 10, y1: -10, x2: 10, y2: 10 },
    { type: 'line', x1: 10, y1: 10, x2: -10, y2: 10 },
    { type: 'line', x1: -10, y1: 10, x2: -10, y2: -10 },
  ],
};
const lofted = await volumeOf([
  rectSketch,
  {
    id: 'lo',
    kind: 'loft',
    name: 'Loft',
    sections: [
      { sketchId: 'rs', z: 0, scale: 1 },
      { sketchId: 'rs', z: 30, scale: 0.5 },
    ],
    ruled: true,
    operation: 'new',
  },
]);
expectVolume('loft frustum', lofted.mass.volume, (30 / 3) * (400 + 100 + 200));
const coil = await volumeOf([
  {
    id: 'co',
    kind: 'coil',
    name: 'Coil',
    radius: 15,
    height: 30,
    revolutions: 3,
    sectionDiameter: 4,
    origin: [0, 0, 0],
    operation: 'new',
  },
]);
const coilLength = Math.hypot(2 * Math.PI * 3 * 15, 30);
check(
  'coil volume approx',
  Math.abs(coil.mass.volume - Math.PI * 4 * coilLength) / coil.mass.volume < 0.01,
  `(${coil.mass.volume} vs ${Math.PI * 4 * coilLength})`,
);
const squareCoil = await volumeOf([
  {
    id: 'co',
    kind: 'coil',
    name: 'Coil',
    radius: 15,
    endRadius: 10,
    height: 30,
    revolutions: 2,
    sectionDiameter: 4,
    sectionShape: 'square',
    handedness: 'left',
    origin: [0, 0, 0],
    operation: 'new',
  },
]);
check(
  'tapered square left coil positive',
  squareCoil.mass.volume > 1000,
  `(${squareCoil.mass.volume})`,
);
const pipe = await volumeOf([
  {
    id: 'pi',
    kind: 'pipe',
    name: 'Pipe',
    path: [
      [0, 0, 0],
      [0, 0, 40],
    ],
    diameter: 10,
    hollowThickness: 2,
    operation: 'new',
  },
]);
expectVolume('hollow pipe', pipe.mass.volume, Math.PI * (25 - 9) * 40);
const splitBoth = await volumeOf([
  boxFeature,
  { id: 'sp', kind: 'split', name: 'Split', plane: 'XY', offset: 5, keep: 'both' },
]);
expectVolume('split keep both', splitBoth.mass.volume, 15000);
const splitPositive = await volumeOf([
  boxFeature,
  { id: 'sp', kind: 'split', name: 'Split', plane: 'XY', offset: 5, keep: 'positive' },
]);
expectVolume('split keep positive', splitPositive.mass.volume, 7500);
const tapered = await volumeOf([
  rectSketch,
  {
    id: 'ex',
    kind: 'extrude',
    name: 'Extrude',
    sketchId: 'rs',
    depth: 10,
    taperAngle: 10,
    operation: 'new',
  },
]);
check(
  'extrude taper reduces volume',
  tapered.mass.volume < 4000 && tapered.mass.volume > 3000,
  `(${tapered.mass.volume})`,
);
const revolvedSymmetric = await volumeOf([
  {
    id: 'ps',
    kind: 'sketch',
    name: 'Profile',
    plane: 'XY',
    entities: [
      { type: 'line', x1: 10, y1: -5, x2: 20, y2: -5 },
      { type: 'line', x1: 20, y1: -5, x2: 20, y2: 5 },
      { type: 'line', x1: 20, y1: 5, x2: 10, y2: 5 },
      { type: 'line', x1: 10, y1: 5, x2: 10, y2: -5 },
    ],
  },
  {
    id: 'rv',
    kind: 'revolve',
    name: 'Revolve',
    sketchId: 'ps',
    axis: 'y',
    angle: 180,
    symmetric: true,
    operation: 'new',
  },
]);
expectVolume(
  'revolve symmetric half washer',
  revolvedSymmetric.mass.volume,
  (Math.PI * (400 - 100) * 10) / 2,
);

// Slice 5: reference geometry, surfaces + thicken, thin/through-all/
// to-object extrude, rib, offset/replace/split face, spotface.
const onOffsetPlane = await volumeOf([
  {
    id: 'pl',
    kind: 'constructionPlane',
    name: 'Offset plane',
    mode: 'offset',
    basePlane: 'XY',
    offset: 20,
  },
  { ...rectSketch, planeId: 'pl' } as CadFeature,
  { id: 'ex', kind: 'extrude', name: 'Extrude', sketchId: 'rs', depth: 10, operation: 'new' },
  {
    id: 'ax',
    kind: 'constructionAxis',
    name: 'Axis',
    mode: 'two-points',
    origin: [0, 0, 0],
    end: [0, 0, 50],
  },
  { id: 'pt', kind: 'constructionPoint', name: 'Point', position: [1, 2, 3] },
]);
expectVolume('extrude on offset construction plane', onOffsetPlane.mass.volume, 4000);
check(
  'construction plane lifts centroid',
  Math.abs(onOffsetPlane.mass.centroid[2] - 25) < 1e-6,
  `(${onOffsetPlane.mass.centroid[2]})`,
);
check(
  'reference geometry returned',
  onOffsetPlane.referenceGeometry.length === 3 &&
    onOffsetPlane.referenceGeometry[0]!.origin[2]! === 20 &&
    onOffsetPlane.referenceGeometry[1]!.direction?.[2] === 1,
);
const threePoints = await volumeOf([
  {
    id: 'pl',
    kind: 'constructionPlane',
    name: 'Three points',
    mode: 'three-points',
    basePlane: 'XY',
    offset: 0,
    points: [
      [0, 0, 5],
      [10, 0, 5],
      [0, 10, 5],
    ],
  },
  { ...rectSketch, planeId: 'pl' } as CadFeature,
  { id: 'ex', kind: 'extrude', name: 'Extrude', sketchId: 'rs', depth: 10, operation: 'new' },
]);
check(
  'three-points plane centroid',
  Math.abs(threePoints.mass.centroid[2] - 10) < 1e-6,
  `(${threePoints.mass.centroid[2]})`,
);
const angled = await volumeOf([
  {
    id: 'pl',
    kind: 'constructionPlane',
    name: 'Angled',
    mode: 'angle',
    basePlane: 'XY',
    offset: 0,
    angle: 45,
    rotationAxis: 'x',
  },
  { ...rectSketch, planeId: 'pl' } as CadFeature,
  { id: 'ex', kind: 'extrude', name: 'Extrude', sketchId: 'rs', depth: 10, operation: 'new' },
]);
expectVolume('extrude on angled plane keeps volume', angled.mass.volume, 4000);
check(
  'angled plane normal',
  Math.abs((angled.referenceGeometry[0]!.normal?.[1] ?? 0) + Math.SQRT1_2) < 1e-9,
  `(${angled.referenceGeometry[0]!.normal})`,
);
const midplane = await volumeOf([
  {
    id: 'pl',
    kind: 'constructionPlane',
    name: 'Midplane',
    mode: 'midplane',
    basePlane: 'XY',
    offset: 0,
    offset2: 20,
  },
  boxFeature,
]);
check('midplane halfway', midplane.referenceGeometry[0]!.origin[2]! === 10);

const lineSketch: CadFeature = {
  id: 'ls',
  kind: 'sketch',
  name: 'Line',
  plane: 'XY',
  entities: [{ type: 'line', x1: 0, y1: 0, x2: 10, y2: 0 }],
};
const sheet = await volumeOf([
  lineSketch,
  {
    id: 'se',
    kind: 'surfaceExtrude',
    name: 'Surface extrude',
    sketchId: 'ls',
    depth: 5,
    operation: 'new',
  },
]);
check('surface extrude area', Math.abs(sheet.mass.area - 50) < 1e-6, `(${sheet.mass.area})`);
check('surface extrude zero volume', Math.abs(sheet.mass.volume) < 1e-9);
const thickened = await volumeOf([
  lineSketch,
  {
    id: 'se',
    kind: 'surfaceExtrude',
    name: 'Surface extrude',
    sketchId: 'ls',
    depth: 5,
    operation: 'new',
  },
  { id: 'th', kind: 'thicken', name: 'Thicken', thickness: 2, side: 'both' },
]);
expectVolume('thicken both sides', thickened.mass.volume, 100);
const patchOffset = await volumeOf([
  rectSketch,
  { id: 'pa', kind: 'patch', name: 'Patch', sketchId: 'rs', z: 3, operation: 'new' },
  { id: 'of', kind: 'offsetSurface', name: 'Offset', distance: 2 },
  { id: 'rn', kind: 'reverseNormal', name: 'Reverse' },
]);
check('patch area', Math.abs(patchOffset.mass.area - 400) < 1e-6, `(${patchOffset.mass.area})`);
check(
  'offset surface height',
  Math.abs(patchOffset.mass.bbox.max[2] - 5) < 1e-6,
  `(${patchOffset.mass.bbox.max[2]})`,
);
const surfaceRevolved = await volumeOf([
  {
    id: 'vs',
    kind: 'sketch',
    name: 'Vertical',
    plane: 'XY',
    entities: [{ type: 'line', x1: 5, y1: 0, x2: 5, y2: 10 }],
  },
  {
    id: 'sr',
    kind: 'surfaceRevolve',
    name: 'Surface revolve',
    sketchId: 'vs',
    axis: 'y',
    angle: 360,
    operation: 'new',
  },
  { id: 'th', kind: 'thicken', name: 'Thicken', thickness: 1, side: 'outside' },
]);
expectVolume(
  'surface revolve thickened tube',
  surfaceRevolved.mass.volume,
  Math.PI * (36 - 25) * 10,
);
const surfaceLofted = await volumeOf([
  lineSketch,
  {
    id: 'sl',
    kind: 'surfaceLoft',
    name: 'Surface loft',
    sections: [
      { sketchId: 'ls', z: 0, scale: 1 },
      { sketchId: 'ls', z: 5, scale: 2 },
    ],
    ruled: true,
    operation: 'new',
  },
]);
check(
  'ruled surface loft area',
  Math.abs(surfaceLofted.mass.area - 75) < 1e-6,
  `(${surfaceLofted.mass.area})`,
);
const unstitched = await volumeOf([
  { ...boxFeature, size: [10, 10, 10], origin: [0, 0, 5] },
  { id: 'un', kind: 'unstitch', name: 'Unstitch' },
]);
check('unstitch area', Math.abs(unstitched.mass.area - 600) < 1e-6, `(${unstitched.mass.area})`);
const restitched = await volumeOf([
  { ...boxFeature, size: [10, 10, 10], origin: [0, 0, 5] },
  { id: 'un', kind: 'unstitch', name: 'Unstitch' },
  { id: 'st', kind: 'stitch', name: 'Stitch', tolerance: 0.001 },
]);
expectVolume('stitch closed shell to solid', restitched.mass.volume, 1000);

const thinInside = await volumeOf([
  rectSketch,
  {
    id: 'ex',
    kind: 'extrude',
    name: 'Thin',
    sketchId: 'rs',
    depth: 10,
    thinWall: 2,
    thinSide: 'inside',
    operation: 'new',
  },
]);
expectVolume('thin extrude inside', thinInside.mass.volume, 4000 - 16 * 16 * 10);
const throughAll = await volumeOf([
  boxFeature,
  {
    id: 'cs',
    kind: 'sketch',
    name: 'Circle',
    plane: 'XY',
    entities: [{ type: 'circle', cx: 0, cy: 0, r: 5 }],
  },
  {
    id: 'ex',
    kind: 'extrude',
    name: 'Cut',
    sketchId: 'cs',
    depth: 1,
    extent: 'through-all',
    operation: 'cut',
  },
]);
expectVolume('extrude through-all cut', throughAll.mass.volume, 15000 - Math.PI * 25 * 10);
const toObject = await volumeOf([
  rectSketch,
  {
    id: 'ex',
    kind: 'extrude',
    name: 'To object',
    sketchId: 'rs',
    depth: 1,
    extent: 'to-object',
    targetZ: 25,
    operation: 'new',
  },
]);
expectVolume('extrude to-object', toObject.mass.volume, 400 * 25);
const ribbed = await volumeOf([
  {
    id: 'ls2',
    kind: 'sketch',
    name: 'Rib line',
    plane: 'XY',
    entities: [{ type: 'line', x1: -20, y1: 0, x2: 20, y2: 0 }],
  },
  {
    id: 'rb',
    kind: 'rib',
    name: 'Rib',
    sketchId: 'ls2',
    ribType: 'rib',
    thickness: 2,
    depth: 10,
    operation: 'new',
  },
]);
expectVolume('rib wall', ribbed.mass.volume, 40 * 2 * 10);
const offsetFace = await volumeOf([
  boxFeature,
  { id: 'of', kind: 'offsetFace', name: 'Offset face', face: 'top', distance: 5 },
]);
expectVolume('offset top face', offsetFace.mass.volume, 15000 + 50 * 30 * 5);
const replacedFace = await volumeOf([
  boxFeature,
  { id: 'rf', kind: 'replaceFace', name: 'Replace face', face: 'top', targetZ: 7 },
]);
expectVolume('replace top face at z=7', replacedFace.mass.volume, 50 * 30 * 7);
const splitFace = await volumeOf([
  boxFeature,
  { id: 'sf', kind: 'splitFace', name: 'Split face', plane: 'XY', offset: 5 },
]);
expectVolume('split face keeps volume', splitFace.mass.volume, 15000);
check('split face adds area', splitFace.mass.area > 4600, `(${splitFace.mass.area})`);
check(
  'split face state ok',
  splitFace.featureStates.every((state) => state.status === 'ok'),
  `(${JSON.stringify(splitFace.featureStates)})`,
);
const spotfaced = await volumeOf([
  boxFeature,
  {
    id: 'h',
    kind: 'hole',
    name: 'Spotface hole',
    position: [0, 0],
    diameter: 6,
    depth: 10,
    throughAll: true,
    holeType: 'spotface',
    counterboreDiameter: 12,
    counterboreDepth: 3,
  },
]);
expectVolume('spotface hole', spotfaced.mass.volume, 15000 - (Math.PI * 9 * 10 + Math.PI * 27 * 3));

// Slice 6 sheet metal: base flange 100x60 t2, edge flanges, hem, contour,
// bend, punch, unfold — analytic volumes + flat-pattern agreement.
const sheetSketch: CadFeature = {
  id: 'sheet-sketch',
  kind: 'sketch',
  name: 'Base',
  plane: 'XY',
  entities: [
    { type: 'line', x1: -50, y1: -30, x2: 50, y2: -30 },
    { type: 'line', x1: 50, y1: -30, x2: 50, y2: 30 },
    { type: 'line', x1: 50, y1: 30, x2: -50, y2: 30 },
    { type: 'line', x1: -50, y1: 30, x2: -50, y2: -30 },
  ],
};
const baseFlange: CadFeature = {
  id: 'base-flange',
  kind: 'flange',
  name: 'Base flange',
  sketchId: 'sheet-sketch',
  operation: 'new',
};
const sheetBase = await volumeOf([sheetSketch, baseFlange]);
expectVolume('base flange', sheetBase.mass.volume, 100 * 60 * 2);
const northFlange: CadFeature = {
  id: 'north-flange',
  kind: 'edgeFlange',
  name: 'North flange',
  edges: ['north'],
  height: 20,
  angle: 90,
};
const bent = await volumeOf([sheetSketch, baseFlange, northFlange]);
// Trimmed base 100x56x2 + bend profile (quarter annulus r2..4 + leg 18x2) x100.
expectVolume(
  'edge flange north',
  bent.mass.volume,
  100 * 56 * 2 + ((Math.PI / 4) * (16 - 4) + 36) * 100,
);
check(
  'edge flange height',
  Math.abs(bent.mass.bbox.max[2] - 22) < 1e-6,
  `(${bent.mass.bbox.max[2]})`,
);
check(
  'edge flange state ok',
  bent.featureStates.every((state) => state.status === 'ok'),
  `(${JSON.stringify(bent.featureStates)})`,
);
const tray = await volumeOf([
  sheetSketch,
  baseFlange,
  { ...northFlange, id: 'tray', edges: ['north', 'south', 'east', 'west'] },
]);
check(
  'tray flanges state ok',
  tray.featureStates.every((state) => state.status === 'ok'),
);
check(
  'tray volume exceeds base',
  tray.mass.volume > sheetBase.mass.volume,
  `(${tray.mass.volume})`,
);
const hemmed = await volumeOf([
  sheetSketch,
  baseFlange,
  { id: 'hem', kind: 'hem', name: 'Hem', edge: 'north', hemType: 'closed', length: 10 },
]);
check(
  'closed hem state ok',
  hemmed.featureStates.every((state) => state.status === 'ok'),
);
check(
  'hem folds back below flange height',
  hemmed.mass.bbox.max[2] < 10,
  `(${hemmed.mass.bbox.max[2]})`,
);
const contoured = await volumeOf([
  sheetSketch,
  baseFlange,
  {
    id: 'contour',
    kind: 'contourFlange',
    name: 'Contour flange',
    edge: 'north',
    profile: [
      [0, 0],
      [0, 15],
      [10, 15],
    ],
  },
]);
check(
  'contour flange state ok',
  contoured.featureStates.every((state) => state.status === 'ok'),
);
check(
  'contour flange reaches profile extent',
  Math.abs(contoured.mass.bbox.max[1] - 40) < 1e-6,
  `(${contoured.mass.bbox.max[1]})`,
);
const bendFeature = await volumeOf([
  sheetSketch,
  baseFlange,
  { id: 'bend', kind: 'bend', name: 'Bend', edge: 'north', distanceFromEdge: 24, angle: 90 },
]);
check(
  'bend feature state ok',
  bendFeature.featureStates.every((state) => state.status === 'ok'),
);
const punched = await volumeOf([
  sheetSketch,
  baseFlange,
  {
    id: 'punch',
    kind: 'punch',
    name: 'Punch',
    shape: 'slot',
    position: [0, 0],
    diameter: 6,
    size: 16,
  },
]);
expectVolume('slot punch', punched.mass.volume, 12000 - (6 * 10 + Math.PI * 9) * 2);
const extrudeCut = await volumeOf([
  sheetSketch,
  baseFlange,
  northFlange,
  {
    id: 'cut-sketch',
    kind: 'sketch',
    name: 'Cut',
    plane: 'XY',
    entities: [{ type: 'circle', cx: 0, cy: 0, r: 5 }],
  },
  {
    id: 'cut',
    kind: 'extrude',
    name: 'Extrude cut',
    sketchId: 'cut-sketch',
    depth: 2,
    operation: 'cut',
  },
]);
expectVolume(
  'extrude cut interoperates with sheet body',
  extrudeCut.mass.volume,
  bent.mass.volume - Math.PI * 25 * 2,
);
const unfolded = await volumeOf([
  sheetSketch,
  baseFlange,
  northFlange,
  { id: 'unfold', kind: 'unfold', name: 'Unfold' },
]);
const developed = bendAllowance(90, 2, 2, 0.44) + 18 - 4;
expectVolume('unfold blank', unfolded.mass.volume, 100 * (60 + developed) * 2);
const pattern = sheetMetalFlatPattern({
  version: 1,
  units: 'mm',
  features: [sheetSketch, baseFlange, northFlange],
});
check(
  'flat pattern agrees with unfold',
  Math.abs(pattern.extents.height - (60 + developed)) < 1e-9 &&
    Math.abs(pattern.area * 2 - unfolded.mass.volume) < 1e-6,
  `(${pattern.extents.height} vs ${60 + developed})`,
);
check(
  'flat pattern dxf layers',
  pattern.dxf.includes('BEND_UP') && pattern.dxf.includes('OUTLINE'),
);

// Assembly §8: two 10mm cubes, hinge-driven overlap + clearance.
const assemblyDesign: CadDesign = {
  version: 1,
  units: 'mm',
  features: [],
  componentDefinitions: [
    {
      id: 'cube',
      name: 'Cube',
      features: [
        {
          id: 'cube-body',
          kind: 'primitive',
          name: 'CubeBody',
          shape: 'box',
          size: [10, 10, 10],
          origin: [0, 0, 0],
          operation: 'new',
        },
      ],
    },
  ],
  components: [
    {
      id: 'a',
      name: 'A',
      definitionId: 'cube',
      transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      grounded: true,
    },
    {
      id: 'b',
      name: 'B',
      definitionId: 'cube',
      parentId: 'a',
      transform: { translation: [5, 0, 0], rotation: [0, 0, 0] },
    },
    {
      id: 'c',
      name: 'C',
      definitionId: 'cube',
      transform: { translation: [40, 0, 0], rotation: [0, 0, 0] },
      phantom: true,
    },
  ],
  joints: [
    {
      id: 'slide-b',
      name: 'SlideB',
      type: 'slider',
      parentInstanceId: 'a',
      childInstanceId: 'b',
      origin: [0, 0, 0],
      axis: [1, 0, 0],
      offset: { translation: [5, 0, 0], rotation: [0, 0, 0] },
      values: [0, 0, 0],
      limits: [{ min: 0, max: 30, rest: 0 }],
    },
  ],
};
const assemblyInstances = (doc: CadDesign) =>
  evaluateAssembly(doc).instances.map((entry) => ({
    instanceId: entry.instance.id,
    name: entry.instance.name,
    definitionId: entry.instance.definitionId,
    features: doc.componentDefinitions?.[0]?.features ?? [],
    matrix: entry.matrix,
    phantom: entry.instance.phantom ?? false,
  }));
const overlapped = await callCadKernel<CadRecomputeResult>({
  op: 'assembly',
  instances: assemblyInstances(assemblyDesign),
});
check(
  'assembly mass excludes phantom',
  Math.abs(overlapped.mass.volume - 2000) < 1e-6,
  `(${overlapped.mass.volume})`,
);
check(
  'assembly interference analytic',
  Math.abs((overlapped.assembly?.interference[0]?.volume ?? 0) - 500) < 1e-6,
  `(${overlapped.assembly?.interference[0]?.volume})`,
);
const drivenDesign = structuredClone(assemblyDesign);
if (drivenDesign.joints) drivenDesign.joints[0]!.values = [25, 0, 0];
const driven = await callCadKernel<CadRecomputeResult>({
  op: 'assembly',
  instances: assemblyInstances(drivenDesign),
  massOnly: true,
});
check('joint drive clears interference', (driven.assembly?.interference.length ?? 1) === 0);
check(
  'assembly clearance analytic',
  Math.abs((driven.assembly?.clearances[0]?.distance ?? -1) - 20) < 1e-6,
  `(${driven.assembly?.clearances[0]?.distance})`,
);

// Slice 8 (§9 history): configuration variant drives the solid,
// timeline marker rolls back, delete heals, CSV round-trips.
const historyBase = defaultCadDesign();
const configuredDesign: CadDesign = {
  ...historyBase,
  parameters: [{ name: 'depth', value: 10 }],
  features: historyBase.features.map((feature) =>
    feature.kind === 'extrude' ? { ...feature, expressions: { depth: 'depth' } } : feature,
  ),
  configurations: [
    { id: 'cfg-1', name: 'Deep', partNumber: 'PN-9', parameterValues: { depth: 20 } },
  ],
  activeConfigurationId: 'cfg-1',
};
const configured = applyCadHistory(configuredDesign);
const configuredResult = await callCadKernel<CadRecomputeResult>({
  op: 'recompute',
  design: resolveDesignParameters(configured.document),
  massOnly: true,
});
expectVolume('configuration variant volume', configuredResult.mass.volume, 30000);
const markedDesign: CadDesign = {
  ...configuredDesign,
  activeConfigurationId: undefined,
  timelineMarker: 2,
  features: [
    ...configuredDesign.features,
    { id: 'hf', kind: 'fillet', name: 'Fillet', radius: 2, edges: 'vertical' },
  ],
};
const marked = applyCadHistory(markedDesign);
check('timeline marker rolled back fillet', marked.rolledBackFeatureIds.join() === 'hf');
const markedResult = await callCadKernel<CadRecomputeResult>({
  op: 'recompute',
  design: resolveDesignParameters(marked.document),
  massOnly: true,
});
expectVolume('timeline marker volume', markedResult.mass.volume, 15000);
const healedDelete = deleteFeatureWithHealing(configuredDesign, 'sketch-1');
check(
  'delete sketch heals extrude',
  healedDelete.healed.length === 1 &&
    healedDelete.document.features.every(
      (feature) => feature.kind === 'sketch' || feature.suppressed,
    ),
);
check(
  'unit + conditional expression',
  Math.abs(evaluateCadExpression('if(1in > 20mm, 2.5cm, 0)', new Map()) - 25) < 1e-9,
);
check(
  'parameter CSV round-trip',
  parametersFromCsv(parametersToCsv(configuredDesign.parameters ?? []))[0]?.name === 'depth',
);
check(
  'configuration CSV round-trip',
  configurationsFromCsv(configurationsToCsv(configuredDesign))[0]?.parameterValues?.depth === 20,
);

// Materials & appearance (§10): mass analytic, face override,
// follow-material sync, custom copy, canvas calibration.
const materialDesign = {
  ...defaultCadDesign(),
  bodyMaterialId: 'aluminium-6061',
  bodyAppearanceId: 'paint-gloss-red',
  faceAppearanceIds: { '3': 'chrome-polished' },
};
const mass = massAnalysis(materialDesign, [{ id: 'body', volumeMm3: 15000, centroid: [0, 0, 5] }]);
check('aluminium mass analytic 40.5 g', Math.abs(mass.totalMassGrams - 40.5) < 1e-9);
check(
  'face override + body appearance resolve',
  resolveAppearance(materialDesign, 3).id === 'chrome-polished' &&
    resolveAppearance(materialDesign).id === 'paint-gloss-red',
);
check(
  'appearance follows material',
  resolveAppearance({ ...materialDesign, appearanceFollowsMaterial: true }).id ===
    'brushed-aluminium',
);
check(
  'custom material copy assigned',
  copyMaterialToCustom(materialDesign, 'abs', 'smoke-abs').bodyMaterialId === 'smoke-abs',
);
check(
  'canvas calibration analytic',
  Math.abs(
    calibrateCanvas(
      {
        id: 'c',
        name: 'C',
        image: 'x.png',
        plane: 'XY',
        origin: [0, 0, 0],
        width: 10,
        opacity: 0.5,
      },
      0.25,
      0.75,
      40,
    ).width - 80,
  ) < 1e-9,
);

// Simulation (§11): static solve on the recomputed default body,
// reactions balance the applied force; thermal endpoints exact.
const simMaterial = findMaterial(materialDesign, 'steel-mild');
if (!simMaterial) throw new Error('steel-mild missing');
const simStatic = solveSimulation({
  mesh: result.mesh,
  material: simMaterial,
  study: {
    id: 'smoke-static',
    name: 'smoke static',
    type: 'static',
    divisions: 8,
    constraints: [{ id: 'c', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } }],
    loads: [
      {
        id: 'l',
        kind: 'force',
        selector: { kind: 'face', axis: 0, side: 'max' },
        vector: [0, 0, -50],
      },
    ],
  },
});
check(
  'simulation reactions balance',
  Math.abs((simStatic.reactionsN?.[2] ?? 0) - 50) < 1e-3,
  `(${simStatic.reactionsN?.join(',')})`,
);
check(
  'simulation stress + safety factor',
  (simStatic.maxVonMisesMpa ?? 0) > 0 && (simStatic.minSafetyFactor ?? 0) > 0,
  `(VM ${simStatic.maxVonMisesMpa?.toFixed(2)} MPa)`,
);
const simThermal = solveSimulation({
  mesh: result.mesh,
  material: simMaterial,
  study: {
    id: 'smoke-thermal',
    name: 'smoke thermal',
    type: 'thermal',
    divisions: 6,
    ambientC: 20,
    loads: [
      {
        id: 'a',
        kind: 'temperature',
        selector: { kind: 'face', axis: 0, side: 'min' },
        magnitude: 20,
      },
      {
        id: 'b',
        kind: 'temperature',
        selector: { kind: 'face', axis: 0, side: 'max' },
        magnitude: 80,
      },
    ],
  },
});
check(
  'simulation thermal endpoints',
  Math.abs((simThermal.minTemperatureC ?? 0) - 20) < 1e-4 &&
    Math.abs((simThermal.maxTemperatureC ?? 0) - 80) < 1e-4,
);

// Generative design (§12): outcomes per material × method on the
// recomputed body, preserve solid, outcome converts to box features.
const genOutcomes = solveGenerative({
  mesh: result.mesh,
  design: materialDesign,
  study: {
    id: 'smoke-gen',
    name: 'smoke generative',
    divisions: 8,
    iterations: 4,
    objective: 'minimise-mass',
    safetyFactorTarget: 2,
    massTargetFraction: 0.5,
    preserveSelectors: [{ kind: 'face', axis: 0, side: 'min' }],
    obstacleSelectors: [{ kind: 'sphere', centre: [0, 0, 5], radius: 6 }],
    loadCases: [
      {
        id: 'lc',
        name: 'tip',
        constraints: [{ id: 'c', kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } }],
        loads: [
          {
            id: 'l',
            kind: 'force',
            selector: { kind: 'face', axis: 0, side: 'max' },
            vector: [0, 0, -50],
          },
        ],
      },
    ],
    manufacturing: [
      { id: 'add', method: 'additive', direction: [0, 0, 1], overhangAngleDeg: 45 },
      { id: 'cast', method: 'casting', direction: [0, 0, 1] },
    ],
    materialCandidates: [
      { materialId: 'aluminium-6061', costPerKg: 12 },
      { materialId: 'steel-mild', costPerKg: 3 },
    ],
  },
});
check(
  'generative outcomes per material x method',
  genOutcomes.length === 4 &&
    genOutcomes.every(
      (o) => o.massGrams > 0 && o.stiffnessNPerMm > 0 && o.thumbnailSvg.includes('<svg'),
    ),
  `(${genOutcomes.map((o) => `${o.materialId}/${o.method} ${o.massGrams.toFixed(1)}g`).join(', ')})`,
);
check(
  'generative mass fraction near target',
  genOutcomes.every((o) => o.massFraction > 0.2 && o.massFraction < 0.85),
);
const genFeatures = outcomeToFeatures(genOutcomes[0]!);
check(
  'generative outcome to editable features',
  genFeatures.length > 0 && genFeatures[0]!.operation === 'new',
  `(${genFeatures.length} boxes)`,
);

// CAM (§13): setup on the recomputed body, 2D toolpaths, simulation,
// Fanuc canned cycle vs GRBL expanded post.
const camSetup = {
  id: 'smoke-setup',
  name: 'Smoke setup',
  stock: {
    kind: 'from-body' as const,
    sizeMm: [54, 34, 12] as [number, number, number],
    offsetMm: [2, 2, 2] as [number, number, number],
  },
  wcs: { originMm: [0, 0, 12] as [number, number, number], axes: 'xyz', offsetCode: 'G54' },
  machineId: 'mill-3axis',
  materialId: 'aluminium-6061',
  operations: [
    {
      id: 'face',
      name: 'Face',
      kind: 'face' as const,
      toolId: 'em10-flat',
      geometry: { kind: 'rect' as const, x: -27, y: -17, width: 54, height: 34 },
      depthMm: 2,
    },
    {
      id: 'pocket',
      name: 'Pocket',
      kind: 'pocket' as const,
      toolId: 'em6-flat',
      geometry: { kind: 'rect' as const, x: -15, y: -10, width: 30, height: 20 },
      depthMm: 5,
      stepdownMm: 2.5,
    },
    {
      id: 'drill',
      name: 'Drill',
      kind: 'drill' as const,
      toolId: 'drill5',
      geometry: {
        kind: 'points' as const,
        points: [
          [-20, -10],
          [20, 10],
        ] as Array<[number, number]>,
      },
      depthMm: 12,
      drillCycle: 'peck' as const,
      peckMm: 3,
    },
  ],
};
const camResult = generateCamToolpaths({
  design,
  setup: camSetup,
  modelBounds: result.mass.bbox,
});
check(
  'cam toolpaths + time',
  camResult.operations.length === 3 &&
    camResult.totalTimeSeconds > 0 &&
    camResult.operations.every((op) => op.moves.length > 2),
  `(${(camResult.totalTimeSeconds / 60).toFixed(2)} min, ${camResult.toolChanges} tools)`,
);
const camSim = simulateCamToolpaths({
  design,
  setup: camSetup,
  result: camResult,
  modelBounds: result.mass.bbox,
});
check(
  'cam simulation removes stock, no gouge',
  camSim.removedVolumeMm3 > 0 && camSim.gougeCells === 0,
  `(${(camSim.removedVolumeMm3 / 1000).toFixed(2)} cm3 removed)`,
);
const fanucPost = postProcessCam({
  setup: camSetup,
  result: camResult,
  options: { postId: 'fanuc' },
});
const grblPost = postProcessCam({
  setup: camSetup,
  result: camResult,
  options: { postId: 'grbl' },
});
check(
  'cam posts fanuc canned / grbl expanded',
  fanucPost.gcode.includes('G83') &&
    !grblPost.gcode.includes('G83') &&
    grblPost.gcode.includes('M2'),
);

// CAM slice 13: 3D strategies, turning, probing, additive/cutting/
// inspection on the same setup shape.
const advSetup = {
  ...camSetup,
  machineId: 'mazak-millturn',
  lathe: {
    chuckDiameterMm: 160,
    chuckLengthMm: 60,
    stockDiameterMm: 34,
    stockLengthMm: 60,
    maxSpindleRpm: 3000,
    subSpindle: true,
  },
  operations: [
    {
      id: 'parallel',
      name: 'Parallel finishing',
      kind: 'parallel-finishing' as const,
      toolId: 'em6-ball',
      geometry: { kind: 'rect' as const, x: -25, y: -15, width: 50, height: 30 },
      topZMm: 20,
      depthMm: 10,
      stepoverFraction: 0.4,
      surface: { kind: 'dome' as const, amplitudeMm: 10, baseZMm: 10 },
    },
    {
      id: 'multi',
      name: 'Multi-axis contour',
      kind: 'multi-axis-contour' as const,
      toolId: 'em6-ball',
      geometry: { kind: 'rect' as const, x: -25, y: -15, width: 50, height: 30 },
      topZMm: 20,
      depthMm: 10,
      stepdownMm: 2.5,
      surface: { kind: 'dome' as const, amplitudeMm: 10, baseZMm: 10 },
      maxToolAxisDeg: 30,
    },
    {
      id: 'turn',
      name: 'Turn rough',
      kind: 'turn-rough' as const,
      toolId: 'turn-cnmg',
      geometry: {
        kind: 'polyline' as const,
        points: [
          [0, 15],
          [20, 15],
          [25, 10],
          [45, 10],
        ] as Array<[number, number]>,
      },
      depthMm: 5,
      stepdownMm: 1.5,
    },
    {
      id: 'probe',
      name: 'Probe surface',
      kind: 'probe' as const,
      toolId: 'em3-flat',
      geometry: { kind: 'rect' as const, x: -25, y: -15, width: 50, height: 30 },
      topZMm: 20,
      depthMm: 10,
      probeKind: 'surface' as const,
      surface: { kind: 'dome' as const, amplitudeMm: 10, baseZMm: 10 },
    },
  ],
};
const advResult = generateCamToolpaths({ design, setup: advSetup, modelBounds: null });
check(
  'cam 3d/turning/probing toolpaths',
  advResult.operations.length === 4 &&
    advResult.operations.every((op) => op.moves.some((m) => m.type === 'feed')) &&
    advResult.operations[1]!.moves.some((m) => m.toolAxis) &&
    (advResult.operations[3]!.probe?.macros.length ?? 0) > 0,
  `(${advResult.operations.map((op) => op.moves.length).join('/')} moves)`,
);
const advPost = postProcessCam({
  setup: advSetup,
  result: advResult,
  options: { postId: 'mazak' },
});
check(
  'cam multi-axis + probe post',
  advPost.gcode.includes(' A') && advPost.gcode.includes('P9811'),
);
const build = additiveBuild({
  machineId: 'metal-dmls',
  shape: { kind: 'sphere', sizeMm: [40, 40, 40] },
});
check(
  'additive orientation/slice/3mf',
  build.layerCount > 100 &&
    build.threeMfParts['3D/3dmodel.model']!.includes('name="part"') &&
    build.massGrams > 0,
  `(${build.layerCount} layers, ${build.orientation.id}, ${build.massGrams.toFixed(0)}g)`,
);
const cutResult = cuttingToolpath({
  process: 'laser',
  materialId: 'aluminium-6061',
  thicknessMm: 2,
  profiles: [{ geometry: { kind: 'rect', x: 0, y: 0, width: 50, height: 30 } }],
});
const nested = nestParts({
  parts: [{ id: 'flat', widthMm: 400, heightMm: 300, quantity: 3 }],
  sheetWidthMm: 1000,
  sheetHeightMm: 500,
});
check(
  'cutting kerf + nesting',
  cutResult.cutLengthMm > 160 && nested.placements.length === 3 && nested.utilisation > 0,
  `(kerf ${cutResult.kerfMm.toFixed(2)}mm, utilisation ${(nested.utilisation * 100).toFixed(0)}%)`,
);
const deviation = inspectionDeviation({
  surface: { kind: 'dome', amplitudeMm: 10, baseZMm: 10 },
  bounds: { minX: -25, minY: -15, maxX: 25, maxY: 15 },
  baseZMm: 10,
  measuredPoints: [[0, 0, 20]],
  toleranceMm: 0.1,
});
const verification = stockVerification({
  result: advResult,
  stockBounds: advResult.stockBounds,
  surface: { kind: 'dome', amplitudeMm: 10, baseZMm: 10 },
});
check(
  'inspection deviation + stock verification',
  deviation.pass && verification.length === 4,
  `(complete ${(verification[1]!.completeFraction * 100).toFixed(0)}% after op 2)`,
);

// Drawings (§14): project the kernel mesh into sheets/views/tables.
const drawing = createDefaultDrawing('Smoke bracket');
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
drawing.views.push({
  id: 'view-section',
  name: 'Section A',
  sheetId: 'sheet-1',
  kind: 'section',
  orientation: 'front',
  position: [330, 90],
  scale: 1,
  style: 'hidden-lines',
  section: { offsetMm: 0, mode: 'full', label: 'A' },
});
const generatedDrawing = generateDrawing({
  design,
  drawing,
  result,
  designName: 'Smoke bracket',
});
const drawingLayers = new Set(generatedDrawing.sheets[0]!.primitives.map((p) => p.layer));
check(
  'drawing views/title/tables',
  generatedDrawing.viewStats.length === 4 &&
    generatedDrawing.viewStats.every((view) => view.visibleEdges > 0) &&
    drawingLayers.has('TITLE') &&
    drawingLayers.has('TABLE') &&
    drawingLayers.has('HATCH'),
  `(${generatedDrawing.sheets[0]!.primitives.length} primitives)`,
);
check(
  'drawing exports svg/dxf/pdf',
  drawingSheetToSvg(generatedDrawing.sheets[0]!).includes('layer-VISIBLE') &&
    drawingToDxf(generatedDrawing).includes('LINE') &&
    new TextDecoder().decode(drawingToPdf(generatedDrawing)).startsWith('%PDF-1.4') &&
    verifyPrintScale({ expectedMm: 100, measuredMm: 100 }).pass,
);

// Render & animation (§15): server rasterizer over the kernel mesh,
// storyboard sampling, turntable + publish via ffmpeg.
const renderScene = {
  ...defaultRenderScene(),
  resolution: { preset: 'custom', width: 320, height: 200 },
};
const renderedPng = await renderDesignPng(design, result, renderScene);
check(
  'render scene png',
  renderedPng.width === 320 &&
    renderedPng.triangles > 0 &&
    Buffer.from(renderedPng.base64, 'base64').subarray(1, 4).toString() === 'PNG',
  `(${renderedPng.triangles} triangles, ${renderedPng.environmentName})`,
);
const storyboard = {
  ...defaultStoryboard('storyboard-smoke', 'Smoke storyboard', 'exploded' as const),
  durationSec: 1,
  fps: 6,
  actions: [
    {
      id: 'explode-1',
      name: 'Explode',
      kind: 'explode' as const,
      startSec: 0,
      durationSec: 1,
      easing: 'linear' as const,
      fromFactor: 0,
      toFactor: 1,
    },
    {
      id: 'camera-1',
      name: 'Orbit',
      kind: 'camera' as const,
      startSec: 0,
      durationSec: 1,
      easing: 'linear' as const,
      fromCamera: { azimuthDeg: 35, elevationDeg: 24, distanceScale: 3.2 },
      toCamera: { azimuthDeg: 95, elevationDeg: 18, distanceScale: 2.8 },
    },
  ],
};
check(
  'storyboard sample',
  sampleStoryboard(storyboard, 0.5).explodeFactor === 0.5 &&
    Math.round(sampleStoryboard(storyboard, 1).camera?.azimuthDeg ?? 0) === 95,
);
const published = await publishStoryboard(design, result, renderScene, storyboard, 'mp4', 320, 200);
check(
  'animation publish mp4',
  published.frames === 7 &&
    Buffer.from(published.base64, 'base64').subarray(4, 8).toString() === 'ftyp',
  `(${published.frames} frames)`,
);
const turntableZip = await renderTurntable(
  design,
  result,
  renderScene,
  4,
  'png-sequence',
  160,
  100,
);
check(
  'turntable png sequence',
  turntableZip.frames === 4 &&
    Buffer.from(turntableZip.base64, 'base64').subarray(0, 2).toString() === 'PK',
);

// Electronics + customisation (§16/§17): linked PCB fit/cooling/ECAD,
// Fusion keybindings, script console, add-ins.
const smokeBoard = emptyBoard();
smokeBoard.graphics.push({
  uuid: 'edge',
  kind: 'rect',
  layer: 'Edge.Cuts',
  start: [0, 0],
  end: [100, 80],
  width: 0.1,
});
smokeBoard.footprints.push({
  uuid: 'u1',
  libId: 'Package_SO:SOIC-8',
  reference: 'U1',
  value: 'MCU',
  x: 50,
  y: 40,
  angle: 0,
  layer: 'F.Cu',
  pads: [],
  courtyardWidth: 6,
  courtyardHeight: 5,
});
const pcbLink = linkFromBoard(smokeBoard, 'Smoke board');
pcbLink.components[0]!.powerW = 2;
check(
  'electronics outline/fit/cooling/exchange',
  outlineFromSketch(design.features[0]!.kind === 'sketch' ? design.features[0].entities : [])
    .length === 4 &&
    enclosureFit(pcbLink, { min: [-10, -10, -10], max: [110, 90, 30] }).fits &&
    coolingStudy(pcbLink).loads?.length === 1 &&
    pullOutlineToBoard(pcbLink, pcbLink.outline).graphics.length === 4 &&
    ecadExchange(pcbLink, smokeBoard).step?.content.includes('ISO-10303') === true,
);
const scriptResult = runCadScript(design, "design.add_box('Scripted', 10, 10, 10)");
check(
  'customisation script/add-in/bindings',
  scriptResult.design.features.some((f) => f.name === 'Scripted') &&
    cadBindingConflicts({}).length === 0 &&
    normalizeCustomisation(undefined).mousePreset === 'fusion' &&
    parseAddInManifest(
      JSON.stringify({
        id: 'smoke',
        name: 'Smoke',
        commands: [{ id: 'smoke.run', label: 'Run', workspace: 'solid' }],
      }),
    ).addIn !== null,
);

// Accessibility + i18n (§18/§19): prefs/alt text, tree, announcements,
// colour maps, contrast, locale formatting.
const a11yDesign = {
  ...design,
  accessibility: normalizeCadAccessibility({
    ...normalizeCadAccessibility(undefined),
    designAltText: 'Smoke bracket',
  }),
};
check(
  'accessibility tree/announce/colour-map/contrast/i18n',
  accessibleCadTree(a11yDesign, 'cs').some((item) => item.kind === 'feature') &&
    cadAnnouncement({ kind: 'recompute-error', message: 'x' }, 'sk').politeness === 'assertive' &&
    colourMapLegend('viridis', 0, 100, 'MPa', 'cs')[4]!.label.includes('100,00') &&
    viewportContrastCheck(HIGH_CONTRAST_VIEWPORT).allPass &&
    formatCadNumber(12.5, 'cs', { unit: 'mm' }).includes('12,50 mm') &&
    formatCadCount(5, 'feature', 'cs').includes('5 prvků'),
);

// Verification harness (§20): fixture corpus vs analytic reference,
// feature matrix, STEP round-trip, pure harnesses — every check named
// with a stated tolerance; this smoke is the regression run.
{
  const pure = runPureVerification();
  check(
    'verification pure harnesses all pass',
    pure.length >= 19 && pure.every((entry) => entry.pass),
    `(${pure.filter((entry) => entry.pass).length}/${pure.length})`,
  );
  check(
    'verification catalogue complete',
    verificationCatalogue().fixtures.length === 4 &&
      verificationCatalogue().featureMatrix.length === CAD_FEATURE_MATRIX.length,
  );
  for (const fixture of CAD_FIXTURES) {
    const fixtureResult = await callCadKernel<CadRecomputeResult>({
      op: 'recompute',
      design: fixture.design,
    });
    const fixtureChecks = compareMassProperties(fixture, fixtureResult.mass);
    check(
      `verification fixture ${fixture.id} mass vs analytic`,
      fixtureChecks.every((entry) => entry.pass),
      `(${fixtureChecks
        .map((entry) => `${entry.id.split('.').pop()}=${entry.actual}/${entry.expected}`)
        .join(' ')})`,
    );
  }
  for (const entry of CAD_FEATURE_MATRIX) {
    const matrixResult = await callCadKernel<CadRecomputeResult>({
      op: 'recompute',
      design: entry.design,
    });
    const matrixCheck = compareFeatureMatrix(entry, matrixResult.mass);
    check(
      `verification feature-matrix ${entry.kind}`,
      matrixCheck.pass,
      `(${matrixCheck.actual}/${matrixCheck.expected})`,
    );
  }
  const bracketExport = await callCadKernel<{ dataBase64: string; mass: CadMassProperties }>({
    op: 'exportStep',
    design: CAD_FIXTURES[0]!.design,
  });
  const bracketImport = await callCadKernel<CadRecomputeResult>({
    op: 'importStep',
    dataBase64: bracketExport.dataBase64,
  });
  const stepChecks = compareStepRoundTrip(bracketExport.mass, bracketImport.mass);
  check(
    'verification STEP round-trip bracket',
    stepChecks.every((entry) => entry.pass),
    `(${stepChecks.map((entry) => `${entry.id}=${entry.actual}/${entry.expected}`).join(' ')})`,
  );
}

// MCP projection: cad procedures are tools.
// Documents & projects (§1): templates, library search, units,
// thumbnail, recovery decision.
{
  const sheetMetal = cadDesignFromTemplate('sheet-metal');
  const entry = {
    id: 1,
    name: 'Bracket',
    ownerId: 'smoke',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    meta: {
      ...normalizeCadDocumentMeta(sheetMetal.documentMeta),
      partNumber: 'BRK-1',
      pinned: true,
    },
    materialId: sheetMetal.bodyMaterialId ?? null,
    featureCount: sheetMetal.features.length,
    thumbnailSvg: cadDesignThumbnailSvg(sheetMetal, 'Bracket'),
  };
  check(
    'documents templates/library/units/thumbnail/recovery',
    CAD_TEMPLATES.length === 7 &&
      sheetMetal.sheetMetalRule?.thickness === 1.5 &&
      cadDesignFromTemplate('direct-modelling').documentMeta?.directModelling === true &&
      searchCadLibrary([entry], { search: 'brk-1' }).length === 1 &&
      formatCadLength(38.1, {
        displayUnit: 'in',
        fractionalInches: true,
        precision: 2,
      }) === '1 1/2 in' &&
      Math.abs((parseCadLength('1 1/2 in', 'mm') ?? 0) - 38.1) < 1e-9 &&
      entry.thumbnailSvg.includes('<polygon') &&
      cadRecoveryOffer('2026-12-27T11:00:00Z', '2026-12-27T10:00:00Z').offer,
  );
}

{
  const base = cadDesignFromTemplate('parametric-metric');
  const changed = structuredClone(base);
  changed.parameters = [...(changed.parameters ?? []), { name: 'bore', value: 12 }];
  const branch = structuredClone(base);
  branch.features = [
    ...branch.features,
    { id: 'branch-box', kind: 'box', width: 5, depth: 5, height: 5 } as never,
  ];
  const merged = mergeCadDesigns(base, changed, branch);
  const assembly = structuredClone(base);
  assembly.componentDefinitions = [{ id: 'def1', name: 'Motor', externalDesignId: 9 }];
  assembly.versioning = {
    branchName: 'main',
    referencePins: { def1: { designId: 9, version: 1 } },
  };
  check(
    'versioning hash/diff/merge/reference/where-used',
    cadDesignContentHash(base) !== cadDesignContentHash(changed) &&
      diffCadDesigns(base, changed).parametersAdded[0]?.name === 'bore' &&
      merged.conflicts.length === 0 &&
      merged.design.features.some((feature) => feature.id === 'branch-box') &&
      merged.design.parameters?.some((param) => param.name === 'bore') === true &&
      cadReferenceStatus(assembly, new Map([[9, 3]]))[0]!.outOfDate &&
      cadWhereUsed(9, [{ id: 10, name: 'Assembly', design: assembly }]).length === 1,
  );
}

// Collaboration (§1): roles, link verdict, mentions, offline plan.
{
  const state = emptyCadCollaboration(7, 'owner', 'Owner');
  state.shares.push({
    email: 'ed@example.com',
    userId: 'ed',
    role: 'edit',
    invitedBy: 'Owner',
    invitedAt: '2026-12-27T00:00:00Z',
  });
  state.links.push({
    id: 'l1',
    tokenHash: 'hash',
    role: 'view',
    isPublic: true,
    passwordSalt: null,
    passwordHash: null,
    expiresAt: null,
    createdBy: 'Owner',
    createdAt: '',
    revokedAt: null,
  });
  const plan = planCadOfflineSync(
    [
      { id: '1', kind: 'comment', baseUpdatedAt: 'x', queuedAt: 'x', body: 'hi' },
      { id: '2', kind: 'save', baseUpdatedAt: 'stale', queuedAt: 'x' },
    ],
    'x',
  );
  check(
    'collaboration roles/link/mentions/offline',
    cadCollabRoleFor(state, { id: 'owner' }) === 'admin' &&
      cadCollabRoleFor(state, { id: 'ed' }) === 'edit' &&
      cadCollabRoleFor(state, { id: 'stranger' }) === null &&
      cadRolePermissions('view').edit === false &&
      cadLinkVerdict(state, 'hash', null).ok &&
      extractCadMentions('@ed@example.com hi')[0] === 'ed@example.com' &&
      plan.apply.length === 1 &&
      plan.conflicts.length === 1,
  );
}

// Import (§1): IGES round-trip, mesh base feature + downstream join,
// DXF sketch layers, standard part recompute.
{
  const igesDesign = defaultCadDesign();
  const exportedIges = await callCadKernel<{ dataBase64: string }>({
    op: 'exportIges',
    design: igesDesign,
  });
  const importedIges = await callCadKernel<{ mass: { volume: number } }>({
    op: 'importIges',
    dataBase64: exportedIges.dataBase64,
    heal: true,
  });
  check(
    'import IGES export/import round-trip volume',
    Math.abs(importedIges.mass.volume - 15000) < 150,
  );

  const cube = parseStl(
    new TextEncoder().encode(
      [
        'solid cube',
        ...[
          [
            [0, 0, 0],
            [10, 0, 0],
            [10, 10, 0],
          ],
          [
            [0, 0, 0],
            [10, 10, 0],
            [0, 10, 0],
          ],
          [
            [0, 0, 10],
            [10, 10, 10],
            [10, 0, 10],
          ],
          [
            [0, 0, 10],
            [0, 10, 10],
            [10, 10, 10],
          ],
          [
            [0, 0, 0],
            [0, 0, 10],
            [10, 0, 10],
          ],
          [
            [0, 0, 0],
            [10, 0, 10],
            [10, 0, 0],
          ],
          [
            [0, 10, 0],
            [10, 10, 10],
            [0, 10, 10],
          ],
          [
            [0, 10, 0],
            [10, 10, 0],
            [10, 10, 10],
          ],
          [
            [0, 0, 0],
            [0, 10, 0],
            [0, 10, 10],
          ],
          [
            [0, 0, 0],
            [0, 10, 10],
            [0, 0, 10],
          ],
          [
            [10, 0, 0],
            [10, 0, 10],
            [10, 10, 10],
          ],
          [
            [10, 0, 0],
            [10, 10, 10],
            [10, 10, 0],
          ],
        ].map(
          (triangle) =>
            ` facet normal 0 0 0\n  outer loop\n${triangle
              .map((point) => `   vertex ${point.join(' ')}`)
              .join('\n')}\n  endloop\n endfacet`,
        ),
        'endsolid cube',
      ].join('\n'),
    ),
    'cube',
  );
  const healed = healMesh(cube.positions, cube.indices);
  const encoded = encodeMeshForFeature(healed.positions, healed.indices);
  const meshDesign = defaultCadDesign();
  meshDesign.features = [
    {
      id: 'import-1',
      kind: 'import',
      name: 'cube.stl',
      format: 'stl',
      sourceName: 'cube.stl',
      mesh: {
        positionsBase64: encoded.positionsBase64,
        indicesBase64: encoded.indicesBase64,
        triangles: encoded.triangles,
      },
      operation: 'new',
      unitScale: 1,
      healed: true,
    },
    {
      id: 'boss',
      kind: 'primitive',
      name: 'Boss',
      shape: 'cylinder',
      size: [3, 6, 0],
      origin: [5, 5, 13],
      operation: 'join',
    },
  ];
  const meshResult = await callCadKernel<{ mass: { volume: number } }>({
    op: 'recompute',
    design: meshDesign,
  });
  check(
    'import mesh base feature sewn solid + downstream join',
    analyseMesh(healed.positions, healed.indices).watertight &&
      Math.abs(meshResult.mass.volume - (1000 + Math.PI * 9 * 6)) < 5,
  );

  const dxf = parseDxf(
    [
      '0',
      'SECTION',
      '2',
      'ENTITIES',
      '0',
      'LINE',
      '8',
      'Outline',
      '10',
      '0',
      '20',
      '0',
      '11',
      '10',
      '21',
      '0',
      '0',
      'CIRCLE',
      '8',
      'Holes',
      '10',
      '5',
      '20',
      '5',
      '40',
      '2',
      '0',
      'ENDSEC',
      '0',
      'EOF',
    ].join('\n'),
  );
  check(
    'import DXF layers preserved',
    dxf.layers.map((layer) => layer.name).join(',') === 'Outline,Holes',
  );

  const screw = standardPartDesign('socket-head-cap-screw', 'M6', 20);
  const screwResult = await callCadKernel<{ mass: { volume: number } }>({
    op: 'recompute',
    design: screw,
  });
  check(
    'import standard part (ISO 4762 M6x20) recomputes',
    screwResult.mass.volume > 800 && screwResult.mass.volume < 1400,
  );
}

// Export (§1): per-body tessellation, STEP schemas/names/colours,
// selected-instance export, STL + BOM from kernel bodies.
{
  const plateFeatures = [
    {
      id: 'plate-box',
      kind: 'primitive',
      name: 'Plate body',
      shape: 'box',
      size: [40, 20, 4],
      origin: [0, 0, 2],
      operation: 'new',
    },
  ];
  const instances = [
    {
      instanceId: 'a',
      name: 'Plate A',
      definitionId: 'plate',
      features: plateFeatures,
      matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      phantom: false,
      color: '#3366cc',
    },
    {
      instanceId: 'b',
      name: 'Plate B',
      definitionId: 'plate',
      features: plateFeatures,
      matrix: [1, 0, 0, 60, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      phantom: false,
      color: '#cc3333',
    },
  ];
  const exported = await callCadKernel<{
    bodies: Array<{
      instanceId: string;
      name: string;
      definitionId: string;
      phantom: boolean;
      mesh: { positions: number[]; indices: number[] };
      mass: CadMassProperties;
    }>;
  }>({ op: 'exportBodies', instances, deflectionMm: 0.2, angleDegrees: 28.65 });
  check(
    'export bodies per-instance mass vs analytic',
    exported.bodies.length === 2 &&
      exported.bodies.every((body) => Math.abs(body.mass.volume - 3200) < 3.2) &&
      exported.bodies.every((body) => body.mesh.indices.length >= 36),
  );

  const bodies: CadExportBody[] = exported.bodies.map((body) => ({
    id: body.instanceId,
    definitionId: body.definitionId,
    name: body.name,
    color: body.instanceId === 'a' ? '#3366cc' : '#cc3333',
    roughness: 0.4,
    metalness: 0.1,
    opacity: 1,
    materialId: 'aluminium-6061',
    materialName: 'Aluminium 6061',
    positions: body.mesh.positions,
    indices: body.mesh.indices,
    mass: body.mass,
  }));
  const stl = parseStl(bodiesToStlBinary(bodies));
  const healedStl = healMesh(stl.positions, stl.indices, 0.001);
  check(
    'export STL from kernel bodies round-trips volume',
    Math.abs(Math.abs(analyseMesh(healedStl.positions, healedStl.indices).volumeMm3) - 6400) < 6.4,
  );

  const bomDesign: CadDesign = {
    ...defaultCadDesign(),
    componentDefinitions: [{ id: 'plate', name: 'Plate', features: [] }],
    components: [
      {
        id: 'a',
        name: 'Plate A',
        definitionId: 'plate',
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'b',
        name: 'Plate B',
        definitionId: 'plate',
        transform: { translation: [60, 0, 0], rotation: [0, 0, 0] },
      },
    ],
  };
  const rows = bomRows(bomDesign, evaluateAssembly(bomDesign), bodies);
  check(
    'export BOM quantity/mass from kernel bodies',
    rows.length === 1 &&
      rows[0]!.quantity === 2 &&
      Math.abs((rows[0]!.massTotalGrams ?? 0) - 17.28) < 0.02 &&
      bomToCsv(rows).includes('Plate,2,Aluminium 6061'),
  );

  for (const [schema, marker] of [
    ['AP203', 'CONFIG_CONTROL_DESIGN'],
    ['AP214', 'AUTOMOTIVE_DESIGN'],
    ['AP242', 'AP242_MANAGED_MODEL_BASED_3D_ENGINEERING'],
  ] as const) {
    const step = await callCadKernel<{ dataBase64: string; mass: { volume: number } }>({
      op: 'exportAssemblyStep',
      instances,
      schema,
      name: 'Plate assembly',
    });
    const text = Buffer.from(step.dataBase64, 'base64').toString('utf8');
    check(
      `export STEP ${schema} assembly structure/names/colours`,
      text.includes(marker) &&
        text.includes("PRODUCT('Plate assembly'") &&
        text.includes("PRODUCT('Plate A'") &&
        text.includes("PRODUCT('Plate B'") &&
        text.includes('NEXT_ASSEMBLY_USAGE_OCCURRENCE') &&
        text.includes('COLOUR_RGB') &&
        Math.abs(step.mass.volume - 6400) < 6.4,
    );
  }

  const selected = await callCadKernel<{ dataBase64: string; mass: { volume: number } }>({
    op: 'exportAssemblyStep',
    instances: [instances[0]],
    schema: 'AP214',
    name: 'Plate A only',
  });
  const selectedText = Buffer.from(selected.dataBase64, 'base64').toString('utf8');
  check(
    'export STEP selected instance only',
    Math.abs(selected.mass.volume - 3200) < 3.2 &&
      selectedText.includes("PRODUCT('Plate A'") &&
      !selectedText.includes("PRODUCT('Plate B'"),
  );

  const igesAssembly = await callCadKernel<{ dataBase64: string; mass: { volume: number } }>({
    op: 'exportIges',
    instances,
  });
  check(
    'export IGES assembly volume',
    Math.abs(igesAssembly.mass.volume - 6400) < 6.4 && igesAssembly.dataBase64.length > 1000,
  );
}

// Slice 24 (§2 viewport): camera poses, mesh inspect, section area.
{
  const state = defaultCadViewport();
  check('viewport front view', standardViewPose('front', state.pose).direction[1] === -1);
  const cubePositions = [
    0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10,
  ];
  const cubeIndices = [
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2,
    6, 1, 6, 5,
  ];
  const report = inspectMesh(cubePositions, cubeIndices);
  check('viewport inspect cube volume', Math.abs(report.volume - 1000) < 1);
  const section = sectionAnalysis(cubePositions, cubeIndices, 'z', 5);
  check('viewport section area', Math.abs(section.area - 100) < 1);
}

// Slice 25 (§3 sketch geometry): builders, pattern, health.
{
  const rect = buildRectangle('three-point', [0, 0], [10, 0], [10, 4]);
  check(
    'sketch rectangle area',
    Math.abs(Math.abs(sketchHealth(rect).profiles[0]?.area ?? 0) - 40) < 0.01,
  );
  const slot = buildSlot('overall', [0, 0], [30, 0], 10);
  check('sketch slot closed', sketchHealth(slot).profiles[0]?.closed === true);
  check(
    'sketch polygon pattern',
    circularPattern(buildPolygon('inscribed', 6, [0, 0], [10, 0]), [0, 0], 4).length === 24,
  );
}

// Slice 26 (§3 sketch planes/roles/text/projection): engine + kernel
// recompute on an XZ-hosted sketch with a centreline entity that
// must not break the profile, extruded along the XZ normal (+Y).
{
  const frame = resolveSketchFrame({ plane: 'XZ' });
  check('sketch XZ frame normal', frame.normal[1] === 1);
  const roled = setEntityRole(buildRectangle('corner', [0, 0], [10, 4]), 'construction');
  check('sketch role profile empty', sketchHealth(roled).profiles.length === 0);
  check(
    'sketch text explode',
    explodeSketchText({
      id: 't',
      text: 'A1',
      x: 0,
      y: 0,
      height: 6,
      font: 'stroke',
      align: 'left',
    }).length > 4,
  );
  check(
    'sketch project reference',
    projectToSketch(frame, [{ id: 'p', kind: 'point', points: [[1, 2, 3]] }]).points[0]?.x === 1,
  );
  check(
    'sketch intersect section',
    intersectMeshWithSketch(
      resolveSketchFrame({ plane: 'XY', host: { kind: 'planar-face', face: 'top', offset: 5 } }),
      [0, 0, 0, 10, 0, 0, 0, 10, 10],
      [0, 1, 2],
    ).length === 1,
  );
  check(
    'sketch svg import curves',
    importCurvesIntoSketch(
      'svg',
      '<svg viewBox="0 0 10 10"><rect x="1" y="1" width="4" height="4"/></svg>',
    ).entities.length >= 4,
  );
  const xzDesign: CadDesign = {
    version: 1,
    units: 'mm',
    features: [
      {
        id: 'xz-sketch',
        kind: 'sketch',
        name: 'SideSketch',
        plane: 'XZ',
        host: { kind: 'origin', plane: 'XZ' },
        entities: [
          ...buildRectangle('corner', [-10, 0], [10, 10]),
          { type: 'line', x1: -15, y1: 5, x2: 15, y2: 5, role: 'centreline' },
        ],
        points: [{ id: 'pt-1', x: 0, y: 5, role: 'construction' }],
      },
      {
        id: 'xz-extrude',
        kind: 'extrude',
        name: 'SideExtrude',
        sketchId: 'xz-sketch',
        depth: 6,
        operation: 'new',
      },
    ],
  };
  const xz = await callCadKernel<CadRecomputeResult>({ op: 'recompute', design: xzDesign });
  check('sketch XZ extrude volume', Math.abs(xz.mass.volume - 1200) < 1e-6, `(${xz.mass.volume})`);
  check(
    'sketch XZ extrude along +Y',
    Math.abs(xz.mass.bbox.max[1] - 6) < 1e-6 && Math.abs(xz.mass.bbox.min[1]) < 1e-6,
    `(${xz.mass.bbox.min}..${xz.mass.bbox.max})`,
  );
}

// Slice 27 (§3 dimensions/glyphs/inference): measure/format, ordinate,
// auto-dimension, glyphs, inference, expression entry.
{
  const entities = [
    ...buildRectangle('corner', [0, 0], [40, 20]),
    { type: 'circle' as const, cx: 20, cy: 10, r: 5 },
  ];
  const measured = measureDimensions(entities, [
    { id: 'd1', kind: 'diameter', entity: 4, value: 10 },
  ]);
  check('sketch dimension diameter', measured[0]?.formatted === '⌀10' && measured[0].satisfied);
  check(
    'sketch ordinate dimensions',
    ordinateDimensions(entities, [0, 0], 'x').some((o) => o.value === 40),
  );
  check(
    'sketch auto-dimension',
    autoDimension(entities).some((c) => c.kind === 'fix') &&
      autoDimension(entities).some((c) => c.kind === 'diameter'),
  );
  check(
    'sketch constraint glyphs',
    constraintGlyphs(entities, [{ id: 'g1', kind: 'horizontal', entity: 0 }])[0]?.glyph === '—',
  );
  check(
    'sketch infer constraints',
    inferConstraints(entities).some((i) => i.constraint.kind === 'coincident'),
  );
  check(
    'sketch dimension expression',
    Math.abs(dimensionFromExpression('width / 2', { width: 40 }).value - 20) < 1e-9,
  );
}

// Slice 28 (§4 hole + thread): catalogue resolution, multi-centre
// tapped hole, to-object depth, cosmetic vs modelled thread.
{
  const m6 = resolveThread({ standard: 'iso-metric', size: 'M6', class: '6H' });
  check('thread M6 tap drill', m6.tapDrill === 5 && m6.pitch === 1);
  check(
    'thread callout',
    threadCallout({ standard: 'iso-metric', size: 'M6' }, { depth: 10 }) === 'M6×1.0-6H ↧10',
  );
  const plan = resolveHolePlan({
    position: [0, 0],
    diameter: 6,
    depth: 10,
    fit: 'tapped',
    thread: { standard: 'iso-metric', size: 'M6' },
    concentric: { centre: [0, 0], radius: 12, count: 4 },
  });
  check('hole plan concentric tapped', plan.diameter === 5 && plan.centres.length === 4);
  const tapped = await volumeOf([
    boxFeature,
    {
      id: 'h28',
      kind: 'hole',
      name: 'Tapped M6 x4',
      position: [0, 0],
      diameter: 6,
      depth: 10,
      holeType: 'simple',
      fit: 'tapped',
      thread: { standard: 'iso-metric', size: 'M6' },
      depthType: 'through-all',
      resolvedDiameter: plan.diameter,
      resolvedCentres: plan.centres,
      resolvedDepthType: 'through-all',
    },
  ]);
  expectVolume('concentric tapped holes', tapped.mass.volume, 15000 - 4 * Math.PI * 6.25 * 10);
  const toObject = await volumeOf([
    boxFeature,
    {
      id: 'h28b',
      kind: 'hole',
      name: 'To object',
      position: [0, 0],
      diameter: 6,
      depth: 10,
      holeType: 'simple',
      depthType: 'to-object',
      targetZ: 4,
      resolvedDiameter: 6,
      resolvedCentres: [[0, 0]],
      resolvedDepthType: 'to-object',
    },
  ]);
  expectVolume('hole to-object depth', toObject.mass.volume, 15000 - Math.PI * 9 * 6);
  const threadBase: CadFeature[] = [
    boxFeature,
    {
      id: 'h28c',
      kind: 'hole',
      name: 'Minor hole',
      position: [0, 0],
      diameter: m6.minor,
      depth: 10,
      holeType: 'simple',
      resolvedDiameter: m6.minor,
      resolvedCentres: [[0, 0]],
      resolvedDepthType: 'through-all',
    },
  ];
  const cosmetic = await volumeOf([
    ...threadBase,
    {
      id: 't28',
      kind: 'thread',
      name: 'Cosmetic M6',
      position: [0, 0],
      mode: 'cosmetic',
      internal: true,
      thread: { standard: 'iso-metric', size: 'M6' },
      lengthType: 'full',
      resolvedNominal: m6.nominal,
      resolvedPitch: m6.pitch,
      resolvedMinor: m6.minor,
    },
  ]);
  const modelled = await volumeOf([
    ...threadBase,
    {
      id: 't28',
      kind: 'thread',
      name: 'Modelled M6',
      position: [0, 0],
      mode: 'modelled',
      internal: true,
      thread: { standard: 'iso-metric', size: 'M6' },
      lengthType: 'partial',
      length: 8,
      offset: 1,
      resolvedNominal: m6.nominal,
      resolvedPitch: m6.pitch,
      resolvedMinor: m6.minor,
    },
  ]);
  check(
    'modelled internal thread cuts groove',
    modelled.mass.volume < cosmetic.mass.volume - 1,
    `(${modelled.mass.volume} vs cosmetic ${cosmetic.mass.volume})`,
  );
  check(
    'cosmetic thread keeps geometry',
    Math.abs(cosmetic.mass.volume - (15000 - Math.PI * (m6.minor / 2) ** 2 * 10)) < 1e-3,
  );
}

// Slice 29 (§4 dress-up depth): variable/chord/face/full-round fillet,
// corner setback, chamfer modes, tangent chain — analytic where exact.
{
  const resolved = resolveFillet({
    radius: 1,
    edges: 'vertical',
    mode: 'variable',
    radiusEnd: 3,
  });
  check('variable fillet law', resolved.radiusAtMiddle === 2 && resolved.law.length === 2);
  const variable = await volumeOf([
    boxFeature,
    {
      id: 'f29',
      kind: 'fillet',
      name: 'Variable R1-3',
      radius: 1,
      edges: 'vertical',
      mode: 'variable',
      radiusEnd: 3,
    },
  ]);
  // Per corner: (1-π/4)·∫r²dz, r linear 1→3 over 10mm: ∫r²dz = 130/3.
  // OCCT interpolates the radius law, so allow law-interpolation slack.
  check(
    'variable fillet vertical edges',
    Math.abs(variable.mass.volume - (15000 - 4 * (1 - Math.PI / 4) * (130 / 3))) < 2,
    `(${variable.mass.volume})`,
  );
  const stations = await volumeOf([
    boxFeature,
    {
      id: 'f29b',
      kind: 'fillet',
      name: 'Station fillet',
      radius: 1,
      edges: 'vertical',
      mode: 'variable',
      stations: [
        { at: 0, radius: 1 },
        { at: 0.5, radius: 3 },
        { at: 1, radius: 1 },
      ],
    },
  ]);
  check(
    'station fillet between constant bounds',
    stations.mass.volume < 15000 - 4 * (1 - Math.PI) * 10 &&
      stations.mass.volume > 15000 - 4 * (9 - (Math.PI * 9) / 4) * 10,
    `(${stations.mass.volume})`,
  );
  const chord = await volumeOf([
    boxFeature,
    {
      id: 'f29c',
      kind: 'fillet',
      name: 'Chord fillet',
      radius: 9,
      edges: 'vertical',
      mode: 'chord',
      chordLength: 2 * Math.SQRT2,
    },
  ]);
  expectVolume('chord fillet resolves R2', chord.mass.volume, 15000 - 4 * (4 - Math.PI) * 10);
  const face = await volumeOf([
    boxFeature,
    {
      id: 'f29d',
      kind: 'fillet',
      name: 'Face fillet',
      radius: 2,
      edges: 'all',
      mode: 'face',
      faceSet: 'top',
    },
  ]);
  const fullRound = await volumeOf([
    boxFeature,
    {
      id: 'f29e',
      kind: 'fillet',
      name: 'Full round',
      radius: 2,
      edges: 'all',
      mode: 'full-round',
      faceSet: 'top',
    },
  ]);
  check(
    'face fillet rounds top rim only',
    face.mass.volume < 15000 && face.mass.volume > 14000,
    `(${face.mass.volume})`,
  );
  check(
    'full-round rounds both rims',
    fullRound.mass.volume < face.mass.volume - 50,
    `(${fullRound.mass.volume} vs face ${face.mass.volume})`,
  );
  const setback = await volumeOf([
    boxFeature,
    {
      id: 'f29f',
      kind: 'fillet',
      name: 'Setback fillet',
      radius: 3,
      edges: 'vertical',
      cornerSetback: 0.3,
      setbackRadius: 0.5,
    },
  ]);
  check(
    'corner setback removes less than constant R3',
    setback.mass.volume > 15000 - 4 * (9 - (Math.PI * 9) / 4) * 10 && setback.mass.volume < 15000,
    `(${setback.mass.volume})`,
  );
  const chained = await volumeOf([
    boxFeature,
    {
      id: 'f29g',
      kind: 'fillet',
      name: 'Tangent chain fillet',
      radius: 2,
      edges: 'vertical',
      tangentChain: true,
      continuity: 'curvature',
    },
  ]);
  check(
    'tangent-chain curvature fillet applies',
    chained.mass.volume < 15000 &&
      !chained.featureStates.some((f) => f.featureId === 'f29g' && f.status === 'error'),
    `(${chained.mass.volume})`,
  );
  const twoDistance = await volumeOf([
    boxFeature,
    {
      id: 'c29',
      kind: 'chamfer',
      name: 'Two-distance chamfer',
      distance: 2,
      distance2: 4,
      edges: 'vertical',
      mode: 'two-distance',
    },
  ]);
  expectVolume('two-distance chamfer', twoDistance.mass.volume, 15000 - 160);
  const angled = resolveChamfer({
    distance: 2,
    edges: 'vertical',
    mode: 'distance-angle',
    angleDeg: 30,
  });
  const distanceAngle = await volumeOf([
    boxFeature,
    {
      id: 'c29b',
      kind: 'chamfer',
      name: 'Distance-angle chamfer',
      distance: 2,
      edges: 'vertical',
      mode: 'distance-angle',
      angleDeg: 30,
      tangentChain: true,
    },
  ]);
  expectVolume(
    'distance-angle chamfer',
    distanceAngle.mass.volume,
    15000 - (4 * 10 * (2 * angled.distance2)) / 2,
  );
  const flipped = await volumeOf([
    boxFeature,
    {
      id: 'c29c',
      kind: 'chamfer',
      name: 'Flipped chamfer',
      distance: 2,
      distance2: 4,
      edges: 'vertical',
      mode: 'two-distance',
      flip: true,
    },
  ]);
  expectVolume('flipped chamfer same corner area', flipped.mass.volume, 15000 - 160);
}

// Slice 30 (§4 patterns & mirror): face/arbitrary mirror, rectangular
// extent, path pattern, nested pattern — analytic volumes.
{
  const resolved = resolvePattern({
    patternType: 'rectangular',
    spacingType: 'extent',
    counts: [3, 2, 1],
    extent: [40, 30, 10],
  });
  check('rectangular extent instances', resolved.placedCount === 6);
  const faceMirror = await volumeOf([
    boxFeature,
    {
      id: 'm30',
      kind: 'mirror',
      name: 'Mirror right face',
      plane: 'YZ',
      offset: 0,
      operation: 'join',
      face: 'right',
      targetType: 'body',
    },
  ]);
  expectVolume('mirror about right face doubles', faceMirror.mass.volume, 30000);
  const arbitrary = await volumeOf([
    boxFeature,
    {
      id: 'm30b',
      kind: 'mirror',
      name: 'Mirror x=60',
      plane: 'YZ',
      offset: 0,
      operation: 'join',
      planePoint: [60, 0, 0],
      planeNormal: [1, 0, 0],
    },
  ]);
  expectVolume('arbitrary plane mirror doubles', arbitrary.mass.volume, 30000);
  const extent = await volumeOf([
    boxFeature,
    {
      id: 'p30',
      kind: 'pattern',
      name: 'Extent x3',
      patternType: 'rectangular',
      spacingType: 'extent',
      counts: [3, 1, 1],
      extent: [120, 10, 10],
      computeType: 'identical',
      targetType: 'feature',
    },
  ]);
  expectVolume('rectangular extent triples', extent.mass.volume, 45000);
  const path = await volumeOf([
    boxFeature,
    {
      id: 'p30b',
      kind: 'pattern',
      name: 'Path x3',
      patternType: 'path',
      count: 3,
      pathSpacing: 60,
      orientation: 'tangent',
      path: [
        [0, 0, 0],
        [120, 0, 0],
        [120, 60, 0],
      ],
    },
  ]);
  expectVolume('path pattern triples', path.mass.volume, 45000);
  const nested = await volumeOf([
    boxFeature,
    {
      id: 'p30c',
      kind: 'pattern',
      name: 'Nested inner',
      patternType: 'rectangular',
      counts: [2, 1, 1],
      spacing: [60, 10, 10],
    },
    {
      id: 'p30d',
      kind: 'pattern',
      name: 'Nested outer',
      patternType: 'rectangular',
      counts: [1, 2, 1],
      spacing: [10, 40, 10],
      computeType: 'adjust',
    },
  ]);
  expectVolume('pattern of pattern quadruples', nested.mass.volume, 60000);
}

// Slice 31 (§4 draft/combine/move/align): parting-plane + split-face
// draft, combine keep-tool, point-to-point move copy, align —
// analytic volumes (box 50x30x10, draft tan = 0.1).
{
  const angle = (Math.atan(0.1) * 180) / Math.PI;
  check(
    'draft resolution pull/parting',
    resolveDraft({ angle, pullAxis: 'z', partingOffset: 5, split: true }).split,
  );
  check(
    'align resolution translation',
    resolveAlign({ axis: 'z', face: 'min', target: 20 }, { min: [-25, -15, 0], max: [25, 15, 10] })
      .translation[2] === 20,
  );
  const drafted = await volumeOf([
    boxFeature,
    { id: 'd31', kind: 'draft', name: 'Draft', angle, pullAxis: 'z', partingOffset: 0 },
  ]);
  expectVolume('draft about base parting plane', drafted.mass.volume, 15000 - 800 + 40 / 3);
  const split = await volumeOf([
    boxFeature,
    {
      id: 'd31b',
      kind: 'draft',
      name: 'Split draft',
      angle,
      pullAxis: 'z',
      partingOffset: 5,
      split: true,
    },
  ]);
  expectVolume('split-face draft both ways', split.mass.volume, 2 * (7500 - 200 + 5 / 3));
  const cut = await volumeOf([
    boxFeature,
    {
      id: 'c31',
      kind: 'combine',
      name: 'Combine cut',
      operation: 'cut',
      toolShape: 'cylinder',
      toolSize: [5, 20, 0],
      toolOrigin: [0, 0, 5],
    },
  ]);
  expectVolume('combine cut cylinder', cut.mass.volume, 15000 - Math.PI * 250);
  const kept = await volumeOf([
    boxFeature,
    {
      id: 'c31b',
      kind: 'combine',
      name: 'Combine cut keep tool',
      operation: 'cut',
      toolShape: 'cylinder',
      toolSize: [5, 20, 0],
      toolOrigin: [0, 0, 5],
      keepTool: true,
    },
  ]);
  expectVolume(
    'combine keep-tool compound',
    kept.mass.volume,
    15000 - Math.PI * 250 + Math.PI * 500,
  );
  const moved = await volumeOf([
    boxFeature,
    {
      id: 'mv31',
      kind: 'move',
      name: 'Move point-to-point copy',
      translation: [0, 0, 0],
      fromPoint: [0, 0, 0],
      toPoint: [100, 0, 0],
      copy: true,
    },
  ]);
  expectVolume('point-to-point move copy doubles', moved.mass.volume, 30000);
  const aligned = await volumeOf([
    boxFeature,
    { id: 'al31', kind: 'align', name: 'Align min z', axis: 'z', face: 'min', target: 20 },
  ]);
  expectVolume('align keeps volume', aligned.mass.volume, 15000);
  check(
    'align centroid z at 25',
    Math.abs(aligned.mass.centroid[2] - 25) < 1e-6,
    `(${aligned.mass.centroid[2]})`,
  );
}

// Slice 32 (§5 surface depth): sweep with rails, guide-point patch,
// ruled, trim/extend/split, surface fillet — analytic areas.
{
  check(
    'surface resolution + continuity',
    resolveSurface({
      kind: 'surfaceSweep',
      path: [
        [0, 0, 0],
        [0, 0, 30],
      ],
      railScale: 2,
    }).warnings.length === 0 && continuityReport({}).grade === 'G2',
  );
  const swept = await volumeOf([
    lineSketch,
    {
      id: 'ss32',
      kind: 'surfaceSweep',
      name: 'Surface sweep',
      sketchId: 'ls',
      path: [
        [0, 0, 0],
        [0, 0, 5],
      ],
      operation: 'new',
    },
  ]);
  check('surface sweep area', Math.abs(swept.mass.area - 50) < 1e-6, `(${swept.mass.area})`);
  const guided = await volumeOf([
    lineSketch,
    {
      id: 'ss32b',
      kind: 'surfaceSweep',
      name: 'Guided sweep',
      sketchId: 'ls',
      path: [
        [0, 0, 0],
        [0, 0, 5],
      ],
      railScale: 2,
      operation: 'new',
    },
  ]);
  check('guide-rail sweep area', Math.abs(guided.mass.area - 75) < 1e-6, `(${guided.mass.area})`);
  const domed = await volumeOf([
    rectSketch,
    {
      id: 'pa32',
      kind: 'patch',
      name: 'Guide patch',
      sketchId: 'rs',
      z: 0,
      edgeCondition: 'tangent',
      guidePoints: [[0, 0, 10]],
      operation: 'new',
    },
  ]);
  check('guide-point patch domes', domed.mass.area > 400, `(${domed.mass.area})`);
  check(
    'guide-point patch crown height',
    Math.abs(domed.mass.bbox.max[2] - 10) < 1e-6,
    `(${domed.mass.bbox.max[2]})`,
  );
  const ruled = await volumeOf([
    lineSketch,
    {
      id: 'ru32',
      kind: 'ruledSurface',
      name: 'Ruled',
      sections: [
        { sketchId: 'ls', z: 0, scale: 1 },
        { sketchId: 'ls', z: 5, scale: 2 },
      ],
      directionType: 'normal',
      operation: 'new',
    },
  ]);
  check('ruled surface area', Math.abs(ruled.mass.area - 75) < 1e-6, `(${ruled.mass.area})`);
  const trimmed = await volumeOf([
    rectSketch,
    { id: 'pa32b', kind: 'patch', name: 'Patch', sketchId: 'rs', z: 0, operation: 'new' },
    { id: 'tr32', kind: 'trimSurface', name: 'Trim', plane: 'YZ', offset: 0, keep: 'positive' },
  ]);
  check(
    'trim surface halves patch',
    Math.abs(trimmed.mass.area - 200) < 1e-6,
    `(${trimmed.mass.area})`,
  );
  const extended = await volumeOf([
    rectSketch,
    { id: 'pa32c', kind: 'patch', name: 'Patch', sketchId: 'rs', z: 0, operation: 'new' },
    { id: 'ex32', kind: 'extendSurface', name: 'Extend', distance: 5, extensionType: 'natural' },
  ]);
  // 20x20 patch extended 5 each side -> 30x30.
  check(
    'extend surface area',
    Math.abs(extended.mass.area - 900) < 1e-3,
    `(${extended.mass.area})`,
  );
  const splitSheet = await volumeOf([
    rectSketch,
    { id: 'pa32d', kind: 'patch', name: 'Patch', sketchId: 'rs', z: 0, operation: 'new' },
    { id: 'sp32', kind: 'splitSurface', name: 'Split', plane: 'YZ', offset: 0 },
  ]);
  check(
    'split surface keeps area',
    Math.abs(splitSheet.mass.area - 400) < 1e-6,
    `(${splitSheet.mass.area})`,
  );
  const filleted = await volumeOf([
    { ...boxFeature, size: [10, 10, 10], origin: [0, 0, 5] },
    { id: 'un32', kind: 'unstitch', name: 'Unstitch' },
    { id: 'st32', kind: 'stitch', name: 'Stitch', tolerance: 0.001 },
    { id: 'sf32', kind: 'surfaceFillet', name: 'Surface fillet', radius: 1 },
  ]);
  check(
    'surface fillet reduces volume',
    filleted.mass.volume < 1000 && filleted.mass.volume > 900,
    `(${filleted.mass.volume})`,
  );
}

// Slice 33 (§6 form / T-spline sculpting): primitives finish to
// solid/surface/thickened wall in the kernel; validation readout.
{
  const formBox = formPrimitive('box', 40, 2).body;
  check('form box net closed', validateForm(formBox).closed);
  const solid = await volumeOf([
    {
      id: 'fo33',
      kind: 'form',
      name: 'Form box',
      primitive: 'box',
      size: [40, 40, 40],
      body: formBox,
      finish: 'solid',
      subdivision: 1,
      operation: 'new',
    },
  ]);
  check(
    'form finish solid volume',
    solid.mass.volume > 40000 && solid.mass.volume < 64000,
    `(${solid.mass.volume})`,
  );
  const sheet = await volumeOf([
    {
      id: 'fo33b',
      kind: 'form',
      name: 'Form sheet',
      primitive: 'plane',
      size: [40, 40, 0],
      body: formPrimitive('plane', 40, 2).body,
      finish: 'surface',
      subdivision: 1,
      operation: 'new',
    },
  ]);
  check(
    'form finish surface area',
    Math.abs(sheet.mass.area - 1500) < 1e-6,
    `(${sheet.mass.area})`,
  );
  const thick = await volumeOf([
    {
      id: 'fo33c',
      kind: 'form',
      name: 'Form thick',
      primitive: 'plane',
      size: [40, 40, 0],
      body: formPrimitive('plane', 40, 2).body,
      finish: 'solid',
      thickenMm: 3,
      thickenDirection: 'both',
      subdivision: 1,
      operation: 'new',
    },
  ]);
  check('form thicken volume', Math.abs(thick.mass.volume - 4500) < 1e-6, `(${thick.mass.volume})`);
}

// Slice 34 (§9 history depth): dependency-checked reorder, delete
// preview, lost references, conversion, linked-parameter sync.
{
  const histDesign = {
    version: 1,
    units: 'mm',
    historyCapture: false,
    parameters: [{ name: 'width', value: 10, link: { source: 'Sheet1', cell: 'A1' } }],
    features: [
      { id: 'sk34', kind: 'sketch', name: 'Sketch34', plane: 'XY', entities: [] },
      { id: 'ex34', kind: 'extrude', name: 'Extrude34', sketchId: 'sk34', distance: 10 },
      { id: 'fi34', kind: 'fillet', name: 'Fillet34', radius: 2 },
    ],
  } as never;
  check(
    'history reorder ok',
    reorderFeature(histDesign, 'fi34', 0).document.features[0]!.id === 'fi34',
  );
  let blocked = false;
  try {
    reorderFeature(histDesign, 'sk34', 2);
  } catch {
    blocked = true;
  }
  check('history reorder blocked by dependency', blocked);
  check(
    'history delete preview dependents',
    deletePreview(histDesign, 'sk34').dependents.includes('Extrude34'),
  );
  check('history no lost references', lostReferences(histDesign).length === 0);
  const converted = convertDirectToParametric(histDesign);
  check('history convert base first', timelineEntries(converted.document)[0]!.kind === 'base');
  check(
    'history linked sync',
    syncLinkedParameters(histDesign, { 'Sheet1!A1': 7 }).updated.includes('width'),
  );
}

// Slice 33 (§6 form / T-spline sculpting): primitive control nets,
// edit falloff, finish-form solid, thickened plane sheet.
{
  const resolved = resolveForm({
    primitive: 'box',
    size: [40, 30, 20],
    segments: [2, 2],
    operations: [{ op: 'convert', target: 'solid' }],
  });
  check(
    'form box net closed with exact volume',
    resolved.analysis.closed && Math.abs(resolved.analysis.volume - 24000) < 1e-6,
  );
  const formBox = await volumeOf([
    {
      id: 'form33',
      kind: 'form',
      name: 'Form box',
      primitive: 'box',
      size: [40, 30, 20],
      segments: [2, 2],
      operations: [{ op: 'convert', target: 'solid' }],
      operation: 'new',
    },
  ]);
  expectVolume('form box finish-form solid', formBox.mass.volume, 24000);
  const formPlane = await volumeOf([
    {
      id: 'form33b',
      kind: 'form',
      name: 'Form plane thickened',
      primitive: 'plane',
      size: [40, 30, 0],
      segments: [2, 2],
      operations: [{ op: 'thicken', thickness: 2, direction: 'outside' }],
      operation: 'new',
    },
  ]);
  expectVolume('form plane thickened wall', formPlane.mass.volume, 2400);
  const formQuadball = await volumeOf([
    {
      id: 'form33c',
      kind: 'form',
      name: 'Form quadball',
      primitive: 'quadball',
      size: [60, 60, 60],
      segments: [3, 3],
      operations: [
        { op: 'edit', selection: [0], translation: [0, 0, 5], falloffRadius: 30 },
        { op: 'subdivide' },
      ],
      operation: 'new',
    },
  ]);
  check(
    'form quadball edited solid volume sane',
    formQuadball.mass.volume > 50000 && formQuadball.mass.volume < 140000,
    `(${formQuadball.mass.volume})`,
  );
}

// Bodies & components (§4): two New Body primitives stay two solids
// in one component compound; per-body properties analytic; metadata
// reconcile + conversion/ground/rigid-group/origin engine checks.
{
  const twoBodies = await volumeOf([
    {
      id: 'bb-a',
      kind: 'primitive',
      name: 'Bracket',
      shape: 'box',
      size: [10, 10, 10],
      origin: [0, 0, 5],
      operation: 'new',
    },
    {
      id: 'bb-b',
      kind: 'primitive',
      name: 'Spacer',
      shape: 'box',
      size: [20, 10, 5],
      origin: [50, 0, 2.5],
      operation: 'new',
    },
  ]);
  check(
    'two bodies in one component',
    twoBodies.bodies?.length === 2,
    `(${twoBodies.bodies?.length})`,
  );
  check(
    'per-body volumes analytic',
    Math.abs((twoBodies.bodies?.[0]?.mass.volume ?? 0) - 1000) < 1e-6 &&
      Math.abs((twoBodies.bodies?.[1]?.mass.volume ?? 0) - 1000) < 1e-6,
  );
  check(
    'per-body area/centroid analytic',
    Math.abs((twoBodies.bodies?.[0]?.mass.area ?? 0) - 600) < 1e-6 &&
      Math.abs((twoBodies.bodies?.[1]?.mass.centroid[0] ?? 0) - 50) < 1e-9,
  );
  const bodiesDesign = {
    version: 1,
    units: 'mm',
    features: [],
    bodies: [
      { id: 'body-a', name: 'Bracket', materialId: 'aluminium-6061', featureIds: ['bb-a'] },
      { id: 'body-b', name: 'Spacer', materialId: 'steel-mild', featureIds: ['bb-b'] },
    ],
    componentDefinitions: [
      { id: 'def-a', name: 'A', features: [] },
      { id: 'def-b', name: 'B', features: [] },
    ],
    components: [
      {
        id: 'comp-a',
        name: 'A:1',
        definitionId: 'def-a',
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'comp-b',
        name: 'B:1',
        definitionId: 'def-b',
        transform: { translation: [30, 0, 0], rotation: [0, 0, 0] },
      },
    ],
  } as unknown as CadDesign;
  const rows = reconcileBodies(bodiesDesign, twoBodies.bodies ?? []);
  check(
    'per-body material mass',
    Math.abs((rows[0]?.massGrams ?? 0) - 2.7) < 1e-9 &&
      Math.abs((rows[1]?.massGrams ?? 0) - 7.85) < 1e-9,
  );
  const grouped = createRigidGroup(bodiesDesign, {
    id: 'g-smoke',
    name: 'Frame',
    instanceIds: ['comp-a', 'comp-b'],
  }).document;
  const moved = moveRigidGroup(grouped, 'g-smoke', {
    translation: [10, 0, 0],
    rotation: [0, 0, 0],
  }).document;
  check(
    'rigid group move preserves spacing',
    moved.components?.[1]?.transform.translation[0] === 40,
  );
  const grounded = groundComponent(bodiesDesign, 'comp-b', true, true);
  check(
    'ground snaps to origin',
    grounded.components?.[1]?.transform.translation[0] === 0 &&
      grounded.components?.[1]?.grounded === true,
  );
  check(
    'component origin planes independent',
    componentOriginPlanes(
      {
        ...(bodiesDesign as object),
        componentDefinitions: [
          {
            id: 'def-a',
            name: 'A',
            origin: { translation: [100, 0, 0], rotation: [0, 0, 90] },
            features: [],
          },
        ],
      } as never,
      'def-a',
    ).origin[0] === 100,
  );
  check(
    'component from body records instance',
    componentFromBody(bodiesDesign, 'body-a', {
      definitionId: 'def-bracket',
      instanceId: 'bracket-1',
      name: 'Bracket',
    }).document.components?.some((entry) => entry.id === 'bracket-1') === true,
  );
}

// Slice 32 (§5 surfaces): sweep rails, patch conditions/guides, ruled
// direction types, trim keep sides, untrim, extend — analytic areas.
{
  const expectArea = (label: string, actual: number, expected: number) =>
    check(label, Math.abs(actual - expected) < 1e-3, `(${actual} vs ${expected})`);
  const rectPatch: CadFeature = {
    id: 'patch32',
    kind: 'patch',
    name: 'Patch rect',
    sketchId: 'none',
    z: 0,
    operation: 'new',
    boundary: [
      [0, 0, 0],
      [40, 0, 0],
      [40, 30, 0],
      [0, 30, 0],
    ],
  };
  const patch = await volumeOf([rectPatch]);
  expectArea('patch boundary loop area', patch.mass.area, 1200);
  const guided = await volumeOf([{ ...rectPatch, id: 'patch32g', guidePoints: [[20, 15, 6]] }]);
  check('patch guide point raises area', guided.mass.area > 1200, `(${guided.mass.area})`);
  const g0 = await volumeOf([
    {
      ...rectPatch,
      id: 'patch32g0',
      guidePoints: [[20, 15, 6]],
      edgeConditions: ['g0', 'g0', 'g0', 'g0'],
    },
  ]);
  const g2 = await volumeOf([
    {
      ...rectPatch,
      id: 'patch32g2',
      guidePoints: [[20, 15, 6]],
      edgeConditions: ['g2', 'g2', 'g2', 'g2'],
    },
  ]);
  check(
    'patch g2 flatter at edges than g0',
    g2.mass.area < g0.mass.area && g2.mass.area > 1200,
    `(${g2.mass.area} vs ${g0.mass.area})`,
  );
  const guideCurve = await volumeOf([
    {
      ...rectPatch,
      id: 'patch32gc',
      guides: [
        [
          [0, 15, 0],
          [20, 15, 6],
          [40, 15, 0],
        ],
      ],
    },
  ]);
  check('patch guide curve raises area', guideCurve.mass.area > 1200, `(${guideCurve.mass.area})`);

  const sweep = await volumeOf([
    {
      id: 'sweep32',
      kind: 'sweepSurface',
      name: 'Sweep rails',
      profile: [
        [0, 0, 0],
        [20, 0, 0],
      ],
      path: [
        [0, 0, 0],
        [0, 30, 0],
      ],
      rails: [
        [
          [20, 0, 0],
          [20, 30, 0],
        ],
      ],
      operation: 'new',
    },
  ]);
  expectArea('sweep surface with rail rectangle area', sweep.mass.area, 600);
  const sweepWide = await volumeOf([
    {
      id: 'sweep32w',
      kind: 'sweepSurface',
      name: 'Sweep widening rail',
      profile: [
        [0, 0, 0],
        [20, 0, 0],
      ],
      path: [
        [0, 0, 0],
        [0, 30, 0],
      ],
      rails: [
        [
          [20, 0, 0],
          [40, 30, 0],
        ],
      ],
      operation: 'new',
    },
  ]);
  expectArea('sweep widening rail trapezoid area', sweepWide.mass.area, 900);

  const ruled = await volumeOf([
    {
      id: 'ruled32',
      kind: 'ruledSurface',
      name: 'Ruled normal',
      edgeA: [
        [0, 0, 0],
        [40, 0, 0],
      ],
      edgeB: [
        [0, 30, 0],
        [40, 30, 0],
      ],
      directionType: 'normal',
      operation: 'new',
    },
  ]);
  expectArea('ruled surface rectangle area', ruled.mass.area, 1200);
  const ruledSweep = await volumeOf([
    {
      id: 'ruled32s',
      kind: 'ruledSurface',
      name: 'Ruled sweep direction',
      edgeA: [
        [0, 0, 0],
        [40, 0, 0],
      ],
      edgeB: [
        [0, 30, 0],
        [40, 30, 0],
      ],
      directionType: 'sweep',
      direction: [0, 0, 1],
      distance: 10,
      operation: 'new',
    },
  ]);
  check(
    'ruled sweep direction lifts edge B',
    ruledSweep.mass.area > 1200,
    `(${ruledSweep.mass.area})`,
  );
  const ruledTangent = await volumeOf([
    {
      id: 'ruled32t',
      kind: 'ruledSurface',
      name: 'Ruled tangent direction',
      edgeA: [
        [0, 0, 0],
        [40, 0, 0],
      ],
      edgeB: [
        [0, 30, 0],
        [40, 30, 0],
      ],
      directionType: 'tangent',
      tangentShift: 0.5,
      operation: 'new',
    },
  ]);
  check(
    'ruled tangent direction shifts correspondence',
    ruledTangent.mass.area < 1200 && ruledTangent.mass.area > 0,
    `(${ruledTangent.mass.area})`,
  );

  const trimPlane = (keepSide: 'inside' | 'outside' | 'both'): CadFeature => ({
    id: `trim32-${keepSide}`,
    kind: 'trimSurface',
    name: `Trim ${keepSide}`,
    tool: 'plane',
    keepSide,
    planePoint: [20, 0, 0],
    planeNormal: [1, 0, 0],
  });
  expectArea(
    'trim plane keep inside half area',
    (await volumeOf([rectPatch, trimPlane('inside')])).mass.area,
    600,
  );
  expectArea(
    'trim plane keep outside half area',
    (await volumeOf([rectPatch, trimPlane('outside')])).mass.area,
    600,
  );
  expectArea(
    'trim plane keep both full area',
    (await volumeOf([rectPatch, trimPlane('both')])).mass.area,
    1200,
  );
  const trimCurve = await volumeOf([
    rectPatch,
    {
      id: 'trim32c',
      kind: 'trimSurface',
      name: 'Trim curve',
      tool: 'curve',
      keepSide: 'inside',
      curve: [
        [0, 0, 0],
        [20, 0, 0],
        [20, 30, 0],
        [0, 30, 0],
      ],
    },
  ]);
  expectArea('trim by curve loop half area', trimCurve.mass.area, 600);
  const trimSketch = await volumeOf([
    {
      id: 'sketch32',
      kind: 'sketch',
      name: 'Trim sketch',
      plane: 'XY',
      entities: [
        { type: 'line', x1: 0, y1: 0, x2: 20, y2: 0 },
        { type: 'line', x1: 20, y1: 0, x2: 20, y2: 30 },
        { type: 'line', x1: 20, y1: 30, x2: 0, y2: 30 },
        { type: 'line', x1: 0, y1: 30, x2: 0, y2: 0 },
      ],
    },
    rectPatch,
    {
      id: 'trim32s',
      kind: 'trimSurface',
      name: 'Trim sketch tool',
      tool: 'sketch',
      keepSide: 'outside',
      sketchId: 'sketch32',
      z: 0,
    },
  ]);
  expectArea('trim by sketch keep outside half area', trimSketch.mass.area, 600);
  const trimFace = await volumeOf([
    rectPatch,
    {
      id: 'trim32f',
      kind: 'trimSurface',
      name: 'Trim face',
      tool: 'face',
      keepSide: 'inside',
      face: 'right',
      planePoint: [20, 0, 0],
      planeNormal: [1, 0, 0],
    },
  ]);
  expectArea('trim by face plane half area', trimFace.mass.area, 600);

  const untrimmed = await volumeOf([
    rectPatch,
    trimPlane('inside'),
    {
      id: 'untrim32',
      kind: 'untrimSurface',
      name: 'Untrim',
      targetFeatureId: 'trim32-inside',
    },
  ]);
  expectArea('untrim restores pre-trim area', untrimmed.mass.area, 1200);

  const extended = await volumeOf([
    rectPatch,
    {
      id: 'extend32',
      kind: 'extendSurface',
      name: 'Extend east',
      edge: 'east',
      distance: 10,
      extensionType: 'natural',
    },
  ]);
  expectArea('extend natural area delta', extended.mass.area, 1500);
  const extendedLinear = await volumeOf([
    rectPatch,
    {
      id: 'extend32l',
      kind: 'extendSurface',
      name: 'Extend east linear',
      edge: 'east',
      distance: 10,
      extensionType: 'linear',
    },
  ]);
  expectArea('extend linear area delta', extendedLinear.mass.area, 1500);
  const extendedTo = await volumeOf([
    rectPatch,
    {
      id: 'extend32t',
      kind: 'extendSurface',
      name: 'Extend to object',
      edge: 'east',
      toPoint: [60, 15, 0],
      extensionType: 'linear',
    },
  ]);
  expectArea('extend to object area', extendedTo.mass.area, 1800);
}

const tools = buildToolRegistry(appRouter).map((tool) => tool.name);
for (const name of [
  'dockflow_cad_recompute',
  'dockflow_cad_exportStep',
  'dockflow_cad_importStep',
  'dockflow_cad_create',
  'dockflow_cad_sheetMetalFlatPattern',
  'dockflow_cad_sheetMetalRules',
  'dockflow_cad_assemblyAnalysis',
  'dockflow_cad_recomputeAll',
  'dockflow_cad_deleteFeature',
  'dockflow_cad_modelParameters',
  'dockflow_cad_exportParametersCsv',
  'dockflow_cad_importConfigurationsCsv',
  'dockflow_cad_snapshotConfiguration',
  'dockflow_cad_materialLibrary',
  'dockflow_cad_appearanceLibrary',
  'dockflow_cad_assignMaterial',
  'dockflow_cad_copyMaterial',
  'dockflow_cad_assignAppearance',
  'dockflow_cad_copyAppearance',
  'dockflow_cad_resolveAppearance',
  'dockflow_cad_massAnalysis',
  'dockflow_cad_calibrateCanvas',
  'dockflow_cad_simulationStudyTypes',
  'dockflow_cad_simulationSolve',
  'dockflow_cad_simulationConvergence',
  'dockflow_cad_simulationCompare',
  'dockflow_cad_simulationProbe',
  'dockflow_cad_simulationReport',
  'dockflow_cad_generativeMethods',
  'dockflow_cad_generativeSolve',
  'dockflow_cad_generativeStart',
  'dockflow_cad_generativeJob',
  'dockflow_cad_generativeCancel',
  'dockflow_cad_generativeFilter',
  'dockflow_cad_generativeScatter',
  'dockflow_cad_generativeOutcomeToDesign',
  'dockflow_cad_camLibrary',
  'dockflow_cad_camGenerate',
  'dockflow_cad_camStart',
  'dockflow_cad_camJob',
  'dockflow_cad_camCancel',
  'dockflow_cad_camSimulate',
  'dockflow_cad_camPost',
  'dockflow_cad_camSetupSheet',
  'dockflow_cad_camImportTools',
  'dockflow_cad_camExportTools',
  'dockflow_cad_camAdditive',
  'dockflow_cad_camCutting',
  'dockflow_cad_camInspection',
  'dockflow_cad_camProbeOffset',
  'dockflow_cad_drawingLibrary',
  'dockflow_cad_drawingGenerate',
  'dockflow_cad_drawingExport',
  'dockflow_cad_drawingRenumberBalloons',
  'dockflow_cad_drawingPrintCheck',
  'dockflow_cad_renderLibrary',
  'dockflow_cad_renderScene',
  'dockflow_cad_renderStart',
  'dockflow_cad_renderJob',
  'dockflow_cad_renderCancel',
  'dockflow_cad_renderTurntable',
  'dockflow_cad_animationSample',
  'dockflow_cad_animationFrame',
  'dockflow_cad_animationPublish',
  'dockflow_cad_animationCaptureJoint',
  'dockflow_cad_electronicsScope',
  'dockflow_cad_electronicsImportBoard',
  'dockflow_cad_electronicsOutline',
  'dockflow_cad_electronicsFit',
  'dockflow_cad_electronicsPullOutline',
  'dockflow_cad_electronicsCooling',
  'dockflow_cad_electronicsExchange',
  'dockflow_cad_customisationCatalogue',
  'dockflow_cad_customisationNormalize',
  'dockflow_cad_customisationAddIn',
  'dockflow_cad_scriptRun',
  'dockflow_cad_macroScript',
  'dockflow_cad_batchPlan',
  'dockflow_cad_accessibilityCatalogue',
  'dockflow_cad_accessibilityNormalize',
  'dockflow_cad_accessibilityTree',
  'dockflow_cad_accessibilityAnnounce',
  'dockflow_cad_accessibilityFormat',
  'dockflow_cad_accessibilityContrast',
  'dockflow_cad_verificationCatalogue',
  'dockflow_cad_verificationRun',
  'dockflow_cad_documents_templates',
  'dockflow_cad_documents_createFromTemplate',
  'dockflow_cad_documents_library',
  'dockflow_cad_documents_open',
  'dockflow_cad_documents_updateMeta',
  'dockflow_cad_documents_setPinned',
  'dockflow_cad_documents_trash',
  'dockflow_cad_documents_restore',
  'dockflow_cad_documents_purge',
  'dockflow_cad_documents_saveCopy',
  'dockflow_cad_documents_saveAs',
  'dockflow_cad_documents_projectOp',
  'dockflow_cad_documents_folderOp',
  'dockflow_cad_documents_clearRecent',
  'dockflow_cad_documents_removeFromRecent',
  'dockflow_cad_documents_recoverySave',
  'dockflow_cad_documents_recoveryStatus',
  'dockflow_cad_documents_recoveryRestore',
  'dockflow_cad_documents_recoveryDiscard',
  'dockflow_cad_versioning_list',
  'dockflow_cad_versioning_snapshot',
  'dockflow_cad_versioning_preview',
  'dockflow_cad_versioning_restore',
  'dockflow_cad_versioning_annotate',
  'dockflow_cad_versioning_compare',
  'dockflow_cad_versioning_branch',
  'dockflow_cad_versioning_mergePreview',
  'dockflow_cad_versioning_merge',
  'dockflow_cad_versioning_references',
  'dockflow_cad_versioning_pinReference',
  'dockflow_cad_versioning_updateReferences',
  'dockflow_cad_versioning_whereUsed',
  'dockflow_cad_collaboration_state',
  'dockflow_cad_collaboration_sharedWithMe',
  'dockflow_cad_collaboration_share',
  'dockflow_cad_collaboration_setShareRole',
  'dockflow_cad_collaboration_revokeShare',
  'dockflow_cad_collaboration_createLink',
  'dockflow_cad_collaboration_revokeLink',
  'dockflow_cad_collaboration_openLink',
  'dockflow_cad_collaboration_presence',
  'dockflow_cad_collaboration_commentAdd',
  'dockflow_cad_collaboration_commentReply',
  'dockflow_cad_collaboration_commentResolve',
  'dockflow_cad_collaboration_commentDelete',
  'dockflow_cad_collaboration_notifications',
  'dockflow_cad_collaboration_lockAcquire',
  'dockflow_cad_collaboration_lockRelease',
  'dockflow_cad_collaboration_offlineSync',
  'dockflow_cad_import_catalogue',
  'dockflow_cad_import_inspect',
  'dockflow_cad_import_intoDesign',
  'dockflow_cad_import_insertComponent',
  'dockflow_cad_import_standardParts',
  'dockflow_cad_import_insertStandardPart',
  'dockflow_cad_exportIges',
  'dockflow_cad_importIges',
  'dockflow_cad_export_catalogue',
  'dockflow_cad_export_model',
  'dockflow_cad_export_batch',
  'dockflow_cad_export_sketchDxf',
  'dockflow_cad_export_flatPattern',
  'dockflow_cad_export_bom',
  'dockflow_cad_export_parameters',
  'dockflow_cad_export_camSetupSheet',
  'dockflow_cad_export_simulationReport',
  'dockflow_cad_export_drawingPdf',
  'dockflow_cad_viewport_catalogue',
  'dockflow_cad_viewport_resolve',
  'dockflow_cad_viewport_namedView',
  'dockflow_cad_viewport_visibility',
  'dockflow_cad_viewport_selectionSet',
  'dockflow_cad_viewport_measure',
  'dockflow_cad_viewport_section',
  'dockflow_cad_viewport_selectBy',
  'dockflow_cad_sketch_catalogue',
  'dockflow_cad_sketch_build',
  'dockflow_cad_sketch_transform',
  'dockflow_cad_sketch_health',
  'dockflow_cad_sketch_snap',
  'dockflow_cad_sketch_frame',
  'dockflow_cad_sketch_lifecycle',
  'dockflow_cad_sketch_roles',
  'dockflow_cad_sketch_text',
  'dockflow_cad_sketch_project',
  'dockflow_cad_sketch_intersect',
  'dockflow_cad_sketch_importCurves',
  'dockflow_cad_sketch_dimensions',
  'dockflow_cad_sketch_autoDimension',
  'dockflow_cad_sketch_inferConstraints',
  'dockflow_cad_sketch_glyphs',
  'dockflow_cad_holeThread_catalogue',
  'dockflow_cad_holeThread_resolve',
  'dockflow_cad_holeThread_holePlan',
  'dockflow_cad_dressUp_catalogue',
  'dockflow_cad_dressUp_resolveFillet',
  'dockflow_cad_dressUp_resolveChamfer',
  'dockflow_cad_pattern_catalogue',
  'dockflow_cad_pattern_resolveMirror',
  'dockflow_cad_pattern_resolvePattern',
  'dockflow_cad_modify_catalogue',
  'dockflow_cad_modify_resolveDraft',
  'dockflow_cad_modify_resolveMove',
  'dockflow_cad_modify_resolveAlign',
  'dockflow_cad_modify_resolveCombine',
  'dockflow_cad_form_catalogue',
  'dockflow_cad_form_resolve',
  'dockflow_cad_form_primitive',
  'dockflow_cad_form_analyze',
  'dockflow_cad_form_interpolate',
  'dockflow_cad_bodies_catalogue',
  'dockflow_cad_bodies_list',
  'dockflow_cad_bodies_validate',
  'dockflow_cad_bodies_properties',
  'dockflow_cad_bodies_add',
  'dockflow_cad_bodies_rename',
  'dockflow_cad_bodies_assignMaterial',
  'dockflow_cad_bodies_setVisible',
  'dockflow_cad_bodies_remove',
  'dockflow_cad_bodies_componentFromBody',
  'dockflow_cad_bodies_componentToBody',
  'dockflow_cad_bodies_activate',
  'dockflow_cad_bodies_appendFeature',
  'dockflow_cad_bodies_ground',
  'dockflow_cad_bodies_rigidGroupCreate',
  'dockflow_cad_bodies_rigidGroupDelete',
  'dockflow_cad_bodies_rigidGroupMove',
  'dockflow_cad_bodies_setOrigin',
  'dockflow_cad_bodies_originPlanes',
  'dockflow_cad_surface_catalogue',
  'dockflow_cad_surface_resolve',
  'dockflow_cad_surface_continuity',
  'dockflow_cad_surface_zebra',
  'dockflow_cad_surface_project',
  'dockflow_cad_surface_wrap',
  'dockflow_cad_surface_silhouette',
  'dockflow_cad_surface_browser',
  'dockflow_cad_surface_resolveSweep',
  'dockflow_cad_surface_resolvePatch',
  'dockflow_cad_surface_resolveRuled',
  'dockflow_cad_surface_resolveTrim',
  'dockflow_cad_surface_resolveExtend',
  'dockflow_cad_form_catalogue',
  'dockflow_cad_form_primitive',
  'dockflow_cad_form_resolve',
  'dockflow_cad_form_edit',
  'dockflow_cad_form_topology',
  'dockflow_cad_form_thicken',
  'dockflow_cad_form_pull',
  'dockflow_cad_form_convertFace',
  'dockflow_cad_form_validate',
  'dockflow_cad_form_browser',
  'dockflow_cad_history_catalogue',
  'dockflow_cad_history_dependencies',
  'dockflow_cad_history_reorder',
  'dockflow_cad_history_deletePreview',
  'dockflow_cad_history_editFields',
  'dockflow_cad_history_applyEdit',
  'dockflow_cad_history_lostReferences',
  'dockflow_cad_history_repair',
  'dockflow_cad_history_timeline',
  'dockflow_cad_history_capturePosition',
  'dockflow_cad_history_convert',
  'dockflow_cad_history_insertConfigured',
  'dockflow_cad_history_syncLinked',
  'dockflow_cad_form_analyze',
  'dockflow_cad_surface_resolveSweep',
  'dockflow_cad_surface_resolvePatch',
  'dockflow_cad_surface_resolveRuled',
  'dockflow_cad_surface_resolveTrim',
  'dockflow_cad_surface_resolveExtend',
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
