import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { cadDesigns } from '../db/schema';
import {
  accessibleCadTree,
  CAD_COLOUR_MAPS,
  CAD_KEYBOARD_HELP,
  CAD_STATE_DESCRIPTORS,
  CAD_TERMINOLOGY,
  cadAnnouncement,
  colourMapLegend,
  DEFAULT_CAD_ACCESSIBILITY,
  dimensionLabel,
  formatCadCount,
  formatCadDate,
  formatCadNumber,
  HIGH_CONTRAST_VIEWPORT,
  normalizeCadAccessibility,
  normalizeCadLocale,
  viewportContrastCheck,
} from '../lib/cad/accessibility';
import {
  captureJointAction,
  explodeOffsets,
  normalizeStoryboard,
  sampleStoryboard,
} from '../lib/cad/animation';
import { explodeAssembly } from '../lib/cad/assembly';
import { enrichBodyResults } from '../lib/cad/bodies';
import {
  CAM_CUTTING_PRESETS,
  CAM_MACHINES,
  CAM_TOOL_LIBRARY,
  camSetupStale,
  camToolsForDesign,
  exportCamTools,
  generateCamToolpaths,
  importCamTools,
} from '../lib/cad/cam';
import {
  ADDITIVE_MACHINES,
  additiveBuild,
  CUTTING_PROCESSES,
  cuttingToolpath,
  inspectionDeviation,
  nestParts,
  stockVerification,
} from '../lib/cad/cam-additive';
import { camSetupSheet, postProcessCam, simulateCamToolpaths } from '../lib/cad/cam-post';
import { probeWorkOffsetUpdate } from '../lib/cad/cam-turning';
import { isCadCollabRowName } from '../lib/cad/collaboration';
import {
  batchPlan,
  CAD_COMMANDS,
  CAD_SCRIPT_HELP,
  CAD_WORKSPACES,
  cadBindingConflicts,
  defaultCustomisation,
  MOUSE_PRESETS,
  macroToScript,
  normalizeCustomisation,
  parseAddInManifest,
  runCadScript,
} from '../lib/cad/customisation';
import { CAD_RECOVERY_PREFIX, normalizeCadDocumentMeta } from '../lib/cad/documents';
import { drawingSheetToSvg, drawingToDxf, drawingToPdf } from '../lib/cad/drawing-export';
import {
  DRAWING_GDT_SYMBOLS,
  DRAWING_SHEET_PRESETS,
  generateDrawing,
  renumberBalloons,
  verifyPrintScale,
} from '../lib/cad/drawings';
import {
  coolingStudy,
  ELECTRONICS_SCOPE,
  ecadExchange,
  enclosureFit,
  findElectronicsLink,
  linkFromBoard,
  normalizeElectronicsLink,
  outlineFromBodyFace,
  outlineFromSketch,
  pullOutlineToBoard,
} from '../lib/cad/electronics';
import {
  filterOutcomes,
  GENERATIVE_METHODS,
  normalizeGenerativeStudy,
  outcomeScatter,
  outcomeToFeatures,
  solveGenerative,
} from '../lib/cad/generative';
import {
  applyCadHistory,
  configurationsFromCsv,
  configurationsToCsv,
  deleteFeatureWithHealing,
  modelParameters,
  parametersFromCsv,
  parametersToCsv,
  snapshotConfiguration,
} from '../lib/cad/history';
import { resolveHolePlan, resolveThread } from '../lib/cad/hole-thread';
import {
  APPEARANCE_LIBRARY,
  calibrateCanvas,
  copyAppearanceToCustom,
  copyMaterialToCustom,
  findAppearance,
  findMaterial,
  massAnalysis,
  PHYSICAL_MATERIAL_LIBRARY,
  resolveAppearance,
} from '../lib/cad/materials';
import {
  defaultRenderScene,
  focalLengthToFovDeg,
  RENDER_ENVIRONMENTS,
  RENDER_RESOLUTION_PRESETS,
} from '../lib/cad/render';
import { resolveDesignParameters } from '../lib/cad/resolve-design-parameters';
import {
  nestFlatPattern,
  SHEET_METAL_RULE_LIBRARY,
  sheetMetalFlatPattern,
} from '../lib/cad/sheet-metal';
import {
  compareResults,
  probeResult,
  SIMULATION_STUDY_TYPES,
  solveSimulation,
  studyMaterial,
} from '../lib/cad/simulation';
import { solveSketch } from '../lib/cad/solve-sketch';
import {
  CAD_FEATURE_MATRIX,
  CAD_FIXTURES,
  type CadHarnessId,
  type CadVerificationCheck,
  compareFeatureMatrix,
  compareMassProperties,
  compareStepRoundTrip,
  runPureVerification,
  verificationCatalogue,
  verificationReport,
} from '../lib/cad/verification';
import { isCadVersionRowName } from '../lib/cad/versioning';
import type {
  CadCamBounds,
  CadCamResult,
  CadCamSetup,
  CadConstraint,
  CadDesign,
  CadDrawing,
  CadGenerativeOutcome,
  CadGenerativeStudy,
  CadMassProperties,
  CadRecomputeResult,
  CadRenderScene,
  CadSimulationStudy,
  CadStoryboard,
} from '../lib/cad-types';
import { parseBoard } from '../lib/kicad/board';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { assemblyRequest, hasAssembly } from './cad-assembly';
import { cadBodiesRouter } from './cad-bodies';
import {
  assertCadCanSave,
  cadCollaborationRouter,
  recordCadSaveActivity,
  resolveCadDesignAccess,
} from './cad-collaboration';
import { cadDocumentsRouter } from './cad-documents';
import { cadDressUpRouter } from './cad-dress-up';
import { createCadExportRouter } from './cad-export';
import { cadFormRouter } from './cad-form';
import { cadHistoryRouter } from './cad-history';
import { cadHoleThreadRouter } from './cad-hole-thread';
import { cadModifyRouter } from './cad-modify';
import { cadSurfaceRouter } from './cad-surface';
import { cadSurfaceRouter as cadSurfacesRouter } from './cad-surfaces';
import { cadImportRouter } from './cad-import';
import {
  accessibilityInput,
  camGeometryInput,
  camSetupInput,
  camSurfaceInput,
  constraintInput,
  customisationInput,
  designInput,
  drawingInput,
  electronicsLinkInput,
  entityInput,
  generativeStudyInput,
  num,
  pointRefInput,
  renderSceneInput,
  simulationStudyInput,
  storyboardInput,
} from './cad-input';
import { cadKernelInstalled, callCadKernel } from './cad-kernel';
import { cadModifyRouter } from './cad-modify';
import { cadPatternRouter } from './cad-pattern';
import {
  cadRenderJobs,
  instanceCentres,
  publishStoryboard,
  renderDesignPng,
  renderTurntable,
  runRenderQueue,
  storyboardRenderOptions,
} from './cad-render';
import { cadSketchRouter } from './cad-sketch';
import { cadSurfaceRouter } from './cad-surface';
import { cadVersioningRouter, snapshotCadVersion } from './cad-versioning';
import { cadViewportRouter } from './cad-viewport';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * CAD editor (Fusion parity, docs/plans/fusion360-editor.md): design
 * documents persist per account; all geometry runs in the OCCT kernel
 * worker. Every procedure is auto-exposed as an MCP tool
 * (dockflow_cad_*), so agents get exactly the human's control.
 */

const MAX_STEP_BASE64 = 96 * 1024 * 1024;

function toClient(row: typeof cadDesigns.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as CadDesign,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function kernel<T>(request: Record<string, unknown>): Promise<T> {
  if (!cadKernelInstalled()) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'CAD kernel (OCCT) is not installed on the server yet',
    });
  }
  try {
    return await callCadKernel<T>(request);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD kernel error',
    });
  }
}

/**
 * Solve every constrained sketch before the kernel sees it, so driving
 * dimensions drive the solid. A conflicting sketch is a named error
 * listing the offending constraints; redundant constraints solve fine.
 */
interface PreparedDesign {
  document: CadDesign;
  warnings: string[];
  rolledBackFeatureIds: string[];
  /** Sketch features that solved with redundant constraints (§9 warning). */
  warningFeatureIds: Array<{ featureId: string; message: string }>;
}

/**
 * Recompute pipeline: active configuration + timeline marker (§9),
 * parameter/expression resolution, sketch solves. Warnings (stale
 * configuration references, redundant constraints) and rolled-back
 * features ride along for the recompute result.
 */
function prepareDesignWithReport(document: CadDesign): PreparedDesign {
  const history = applyCadHistory(document);
  let resolved: CadDesign;
  try {
    resolved = resolveDesignParameters(history.document);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD parameter error',
    });
  }
  const warningFeatureIds: PreparedDesign['warningFeatureIds'] = [];
  const solveFeatures = (features: CadDesign['features']) =>
    features.map((feature) => {
      // Hole/thread catalogue resolution stamps (§4): the kernel
      // stays table-free and cuts resolved centres/diameters.
      if (feature.kind === 'hole') {
        const plan = resolveHolePlan(feature);
        return {
          ...feature,
          resolvedDiameter: plan.diameter,
          resolvedCentres: plan.centres,
          resolvedDepthType: plan.depthType,
        };
      }
      if (feature.kind === 'thread') {
        const resolved = resolveThread(feature.thread);
        return {
          ...feature,
          resolvedNominal: resolved.nominal,
          resolvedPitch: resolved.pitch,
          resolvedMinor: resolved.minor,
        };
      }
      if (feature.kind !== 'sketch' || !feature.constraints?.length) return feature;
      const result = solveSketch(feature.entities, feature.constraints as CadConstraint[]);
      if (!result.solved) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Sketch ${feature.name} has conflicting constraints: ${result.conflictingConstraintIds.join(', ')}`,
        });
      }
      if (result.redundantConstraintIds.length > 0) {
        warningFeatureIds.push({
          featureId: feature.id,
          message: `redundant constraints: ${result.redundantConstraintIds.join(', ')}`,
        });
      }
      return { ...feature, entities: result.entities };
    });
  return {
    warnings: history.warnings,
    rolledBackFeatureIds: history.rolledBackFeatureIds,
    warningFeatureIds,
    document: {
      ...resolved,
      features: solveFeatures(resolved.features),
      componentDefinitions: resolved.componentDefinitions?.map((definition) => ({
        ...definition,
        features: definition.features ? solveFeatures(definition.features) : undefined,
      })),
    },
  };
}

function prepareDesign(document: CadDesign): CadDesign {
  return prepareDesignWithReport(document).document;
}

/** Merge history warnings / rolled-back / warning states into a result. */
function withHistoryStates(
  result: CadRecomputeResult,
  prepared: PreparedDesign,
): CadRecomputeResult {
  const states = [...result.featureStates];
  for (const warning of prepared.warningFeatureIds) {
    if (!states.some((state) => state.featureId === warning.featureId)) {
      states.push({ featureId: warning.featureId, status: 'warning', message: warning.message });
    }
  }
  for (const featureId of prepared.rolledBackFeatureIds) {
    states.push({ featureId, status: 'rolled-back' });
  }
  return {
    ...result,
    featureStates: states,
    warnings: [
      ...prepared.warnings,
      ...prepared.warningFeatureIds.map((warning) => warning.message),
      ...(prepared.rolledBackFeatureIds.length > 0
        ? [`timeline marker rolled back ${prepared.rolledBackFeatureIds.length} feature(s)`]
        : []),
    ],
  };
}

/** Recompute (with study simplification suppressions) → mesh for §11. */
async function simulationMesh(
  userId: string,
  document: CadDesign,
  study: CadSimulationStudy,
): Promise<{ positions: number[]; indices: number[] }> {
  const suppressed = new Set(study.suppressFeatureIds ?? []);
  const simplified: CadDesign = suppressed.size
    ? { ...document, features: document.features.filter((f) => !suppressed.has(f.id)) }
    : document;
  const prepared = prepareDesignWithReport(simplified);
  if (hasAssembly(simplified)) {
    const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
    const result = await kernel<CadRecomputeResult>({ op: 'assembly', instances });
    return result.mesh;
  }
  const result = await kernel<CadRecomputeResult>({
    op: 'recompute',
    design: prepared.document,
  });
  return result.mesh;
}

async function runStudy(userId: string, document: CadDesign, study: CadSimulationStudy) {
  try {
    const mesh = await simulationMesh(userId, document, study);
    return solveSimulation({ mesh, study, material: studyMaterial(document, study) });
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'simulation failed',
    });
  }
}

function findStudy(document: CadDesign, studyId: string): CadSimulationStudy {
  const study = (document.simulationStudies ?? []).find((entry) => entry.id === studyId);
  if (!study) throw new TRPCError({ code: 'NOT_FOUND', message: `unknown study ${studyId}` });
  return study;
}

/** Generative design jobs (§12): in-memory, per-account, cancellable. */
interface GenerativeJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'failed';
  done: number;
  total: number;
  outcomes: CadGenerativeOutcome[];
  error?: string | undefined;
  cancelRequested: boolean;
}
const generativeJobs = new Map<string, GenerativeJob>();
let generativeJobCounter = 0;

function findGenerativeStudy(document: CadDesign, studyId: string): CadGenerativeStudy {
  const study = (document.generativeStudies ?? []).find((entry) => entry.id === studyId);
  if (!study)
    throw new TRPCError({ code: 'NOT_FOUND', message: `unknown generative study ${studyId}` });
  return study;
}

async function generativeMesh(userId: string, document: CadDesign) {
  return simulationMesh(userId, document, {
    id: 'generative',
    name: 'generative',
    type: 'static',
  });
}

function generativeCombos(study: CadGenerativeStudy) {
  const normalized = normalizeGenerativeStudy(study);
  const candidates = normalized.materialCandidates.length
    ? normalized.materialCandidates
    : [{ materialId: 'aluminium-6061', costPerKg: 10 }];
  const manufacturing = normalized.manufacturing.length
    ? normalized.manufacturing
    : [{ id: 'unrestricted', method: 'unrestricted' as const }];
  return candidates.flatMap((candidate) => manufacturing.map((method) => ({ candidate, method })));
}

/** Model bounds from a kernel recompute, for CAM stock-from-body. */
async function camModelBounds(userId: string, document: CadDesign): Promise<CadCamBounds | null> {
  if (!cadKernelInstalled() || document.features.length === 0) return null;
  try {
    const prepared = prepareDesignWithReport(document);
    if (hasAssembly(document)) {
      const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
      const result = await kernel<CadRecomputeResult>({ op: 'assembly', instances });
      return result.mass.bbox;
    }
    const result = await kernel<CadRecomputeResult>({
      op: 'recompute',
      design: prepared.document,
    });
    return result.mass.bbox;
  } catch {
    return null;
  }
}

function findCamSetup(document: CadDesign, setupId: string): CadCamSetup {
  const setup = (document.camSetups ?? []).find((entry) => entry.id === setupId);
  if (!setup) throw new TRPCError({ code: 'NOT_FOUND', message: `unknown CAM setup ${setupId}` });
  return setup;
}

async function runCamGenerate(
  userId: string,
  document: CadDesign,
  setup: CadCamSetup,
): Promise<{ result: CadCamResult; modelBounds: CadCamBounds | null }> {
  const modelBounds = await camModelBounds(userId, document);
  const result = generateCamToolpaths({ design: document, setup, modelBounds });
  if (setup.stock.kind === 'from-body' && !modelBounds)
    result.warnings.push('model bounds unavailable (kernel), stock fell back to the setup size');
  return { result, modelBounds };
}

/** CAM generation jobs (§13): in-memory, per-account, cancellable. */
interface CamJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'failed';
  done: number;
  total: number;
  result: CadCamResult | null;
  error?: string | undefined;
  cancelRequested: boolean;
}
const camJobs = new Map<string, CamJob>();
let camJobCounter = 0;

function findDrawing(
  document: CadDesign,
  drawing: CadDrawing | undefined,
  drawingId: string | undefined,
): CadDrawing {
  if (drawing) return drawing;
  const found =
    (document.drawings ?? []).find((entry) => entry.id === drawingId) ?? document.drawings?.[0];
  if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'design has no drawing' });
  return found;
}

/** Full recompute for drawing projection; bbox fallback without kernel. */
async function recomputeForDrawing(
  userId: string,
  document: CadDesign,
): Promise<{ result: CadRecomputeResult; warning: string | null }> {
  if (cadKernelInstalled() && document.features.length > 0) {
    try {
      const prepared = prepareDesignWithReport(document);
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
        return {
          result: await kernel<CadRecomputeResult>({ op: 'assembly', instances }),
          warning: null,
        };
      }
      return {
        result: await kernel<CadRecomputeResult>({ op: 'recompute', design: prepared.document }),
        warning: null,
      };
    } catch {
      // fall through to the bounding-box drawing
    }
  }
  return {
    result: {
      mesh: { positions: [], indices: [] },
      mass: {
        volume: 0,
        area: 0,
        centroid: [0, 0, 5],
        inertia: [0, 0, 0],
        bbox: { min: [-25, -15, 0], max: [25, 15, 10] },
      },
      featureStates: [],
      referenceGeometry: [],
    },
    warning: 'kernel recompute unavailable; drawing shows the bounding box',
  };
}

/** Drawing PDF for the export router (§1/§14): generate + render. */
async function drawingPdfForExport(
  userId: string,
  document: CadDesign,
  designName: string | undefined,
): Promise<{ filename: string; base64: string }> {
  const drawing = findDrawing(document, undefined, undefined);
  const { result } = await recomputeForDrawing(userId, document);
  const generated = generateDrawing({ design: document, drawing, result, designName });
  return {
    filename: `${drawing.name}.pdf`,
    base64: Buffer.from(drawingToPdf(generated)).toString('base64'),
  };
}

/** Simulation report PDF (§1/§11), shared by the procedure + export. */
async function simulationReportPdf(userId: string, document: CadDesign, studyId: string) {
  const study = findStudy(document, studyId);
  const result = await runStudy(userId, document, study);
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const lines = [
    `Simulation report: ${study.name}`,
    `Type: ${study.type}  Material: ${result.materialId}`,
    `Mesh: ${result.mesh.elements} elements, ${result.mesh.nodes} nodes`,
    `Max von Mises: ${result.maxVonMisesMpa?.toFixed(2) ?? '-'} MPa`,
    `Max displacement: ${result.maxDisplacementMm?.toFixed(4) ?? '-'} mm`,
    `Min safety factor: ${result.minSafetyFactor?.toFixed(2) ?? '-'}`,
    `Reactions (N): ${result.reactionsN?.map((v) => v.toFixed(1)).join(', ') ?? '-'}`,
    `Max temperature: ${result.maxTemperatureC?.toFixed(1) ?? '-'} C`,
    `Modal frequencies (Hz): ${result.modalFrequenciesHz?.map((v) => v.toFixed(1)).join(', ') ?? '-'}`,
    `Buckling load factor: ${result.bucklingLoadFactor?.toFixed(3) ?? '-'}`,
    ...result.warnings.map((warning) => `Warning: ${warning}`),
  ];
  lines.forEach((line, index) => {
    page.drawText(line.slice(0, 110), {
      x: 48,
      y: 790 - index * 22,
      size: index === 0 ? 16 : 11,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
  });
  const bytes = await pdf.save();
  return { pdfBase64: Buffer.from(bytes).toString('base64'), result };
}

/** CAM setup sheet (§1/§13), shared by the procedure + export. */
async function camSetupSheetForExport(
  userId: string,
  document: CadDesign,
  setup: CadCamSetup,
): Promise<{ html: string; setupName: string; toolIds: string[] }> {
  const { result, modelBounds } = await runCamGenerate(userId, document, setup);
  const simulation = simulateCamToolpaths({ design: document, setup, result, modelBounds });
  return {
    html: camSetupSheet({ design: document, setup, result, simulation }),
    setupName: setup.name,
    toolIds: [...new Set(result.operations.map((op) => op.toolId))],
  };
}

function findRenderScene(
  document: CadDesign,
  scene: CadRenderScene | undefined,
  sceneId: string | undefined,
): CadRenderScene {
  if (scene) return scene;
  return (
    (document.renderScenes ?? []).find((entry) => entry.id === sceneId) ??
    document.renderScenes?.[0] ??
    defaultRenderScene()
  );
}

function findStoryboard(
  document: CadDesign,
  storyboard: CadStoryboard | undefined,
  storyboardId: string | undefined,
): CadStoryboard {
  if (storyboard) return normalizeStoryboard(storyboard);
  const found =
    (document.storyboards ?? []).find((entry) => entry.id === storyboardId) ??
    document.storyboards?.[0];
  if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'design has no storyboard' });
  return normalizeStoryboard(found);
}

/** Bbox box mesh so renders still show the model envelope when the
 * kernel recompute is unavailable (warning carried to the caller). */
function ensureRenderMesh(result: CadRecomputeResult): CadRecomputeResult {
  if (result.mesh.positions.length > 0) return result;
  const { min, max } = result.mass.bbox;
  const corners: Array<[number, number, number]> = [
    [min[0], min[1], min[2]],
    [max[0], min[1], min[2]],
    [max[0], max[1], min[2]],
    [min[0], max[1], min[2]],
    [min[0], min[1], max[2]],
    [max[0], min[1], max[2]],
    [max[0], max[1], max[2]],
    [min[0], max[1], max[2]],
  ];
  const faces = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  const indices: number[] = [];
  for (const [a, b, c, d] of faces) indices.push(a, b, c, a, c, d);
  return { ...result, mesh: { positions: corners.flat(), indices } };
}

export const cadRouter = t.router({
  kernelStatus: protectedProcedure.query(async () => {
    if (!cadKernelInstalled()) return { installed: false, kernel: null };
    try {
      const health = await callCadKernel<{ kernel: string }>({ op: 'health' });
      return { installed: true, kernel: health.kernel };
    } catch {
      return { installed: false, kernel: null };
    }
  }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(cadDesigns)
      .where(eq(cadDesigns.userId, ctx.session.user.id))
      .orderBy(desc(cadDesigns.updatedAt));
    return rows
      .filter(
        (row) =>
          !row.name.startsWith(CAD_RECOVERY_PREFIX) &&
          !isCadVersionRowName(row.name) &&
          !isCadCollabRowName(row.name) &&
          !normalizeCadDocumentMeta((row.document as CadDesign)?.documentMeta).trashedAt,
      )
      .map((row) => ({
        id: row.id,
        name: row.name,
        updatedAt: row.updatedAt.toISOString(),
      }));
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      return { ...toClient(access.row), collabRole: access.role };
    }),
  create: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1).max(200), document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(cadDesigns)
        .values({ userId: ctx.session.user.id, name: input.name, document: input.document })
        .returning();
      await snapshotCadVersion(ctx.session.user, row.id, input.document as CadDesign, {
        source: 'save',
      });
      return toClient(row);
    }),
  save: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: z.string().trim().min(1).max(200).optional(),
        document: designInput.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const access = await resolveCadDesignAccess(ctx.session.user, input.id);
      assertCadCanSave(access, ctx.session.user);
      if (input.baseUpdatedAt) {
        assertWriteBaseCurrent(input.baseUpdatedAt, access.row.updatedAt);
      }
      const [row] = await db
        .update(cadDesigns)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.document !== undefined ? { document: input.document } : {}),
          updatedAt: new Date(),
        })
        .where(eq(cadDesigns.id, input.id))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      if (input.document !== undefined) {
        await snapshotCadVersion(
          {
            id: access.row.userId,
            name: ctx.session.user.name,
            email: ctx.session.user.email,
          },
          row.id,
          row.document as CadDesign,
          { source: 'save' },
        );
      }
      await recordCadSaveActivity(access, ctx.session.user);
      return { ...toClient(row), collabRole: access.role };
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(cadDesigns)
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .returning({ id: cadDesigns.id });
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      }
      return { deleted: true };
    }),
  solveSketch: protectedProcedure
    .input(
      z.object({
        entities: z.array(entityInput).max(10000),
        constraints: z.array(constraintInput).max(10000),
        drag: z.object({ point: pointRefInput, x: num, y: num }).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      solveSketch(input.entities, input.constraints as CadConstraint[], input.drag),
    ),
  recompute: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const prepared = prepareDesignWithReport(document);
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(
          ctx.session.user.id,
          prepared.document,
          prepareDesign,
        );
        return enrichBodyResults(
          document,
          withHistoryStates(
            await kernel<CadRecomputeResult>({ op: 'assembly', instances }),
            prepared,
          ),
        );
      }
      return enrichBodyResults(
        document,
        withHistoryStates(
          await kernel<CadRecomputeResult>({ op: 'recompute', design: prepared.document }),
          prepared,
        ),
      );
    }),
  /** Force a full rebuild (§9): every feature replays through the
   * kernel; there is no incremental cache to bypass, so this is the
   * recompute pipeline run explicitly end to end. */
  recomputeAll: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const prepared = prepareDesignWithReport(document);
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(
          ctx.session.user.id,
          prepared.document,
          prepareDesign,
        );
        return enrichBodyResults(
          document,
          withHistoryStates(
            await kernel<CadRecomputeResult>({ op: 'assembly', instances }),
            prepared,
          ),
        );
      }
      return enrichBodyResults(
        document,
        withHistoryStates(
          await kernel<CadRecomputeResult>({ op: 'recompute', design: prepared.document }),
          prepared,
        ),
      );
    }),
  /** Delete a feature, healing references to it (§9); returns the new
   * document plus every heal applied, for the confirmation prompt. */
  deleteFeature: protectedProcedure
    .input(z.object({ document: designInput, featureId: z.string().min(1).max(100) }))
    .mutation(async ({ input }) => {
      try {
        return deleteFeatureWithHealing(input.document as CadDesign, input.featureId);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'delete failed',
        });
      }
    }),
  /** Every numeric feature input as a model parameter (§9). */
  modelParameters: protectedProcedure
    .input(z.object({ document: designInput }))
    .query(async ({ input }) => modelParameters(input.document as CadDesign)),
  exportParametersCsv: protectedProcedure
    .input(z.object({ document: designInput }))
    .query(async ({ input }) => ({
      csv: parametersToCsv((input.document as CadDesign).parameters ?? []),
    })),
  importParametersCsv: protectedProcedure
    .input(z.object({ csv: z.string().max(1_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return { parameters: parametersFromCsv(input.csv) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'parameter CSV import failed',
        });
      }
    }),
  exportConfigurationsCsv: protectedProcedure
    .input(z.object({ document: designInput }))
    .query(async ({ input }) => ({ csv: configurationsToCsv(input.document as CadDesign) })),
  importConfigurationsCsv: protectedProcedure
    .input(z.object({ csv: z.string().max(1_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return { configurations: configurationsFromCsv(input.csv) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'configuration CSV import failed',
        });
      }
    }),
  /** Snapshot current values/suppression as a configuration variant. */
  snapshotConfiguration: protectedProcedure
    .input(
      z.object({
        document: designInput,
        id: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200),
      }),
    )
    .mutation(async ({ input }) => ({
      configuration: snapshotConfiguration(input.document as CadDesign, input.id, input.name),
    })),
  exportStep: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(ctx.session.user.id, document, prepareDesign);
        return kernel<{ dataBase64: string; mass: CadMassProperties }>({
          op: 'exportAssemblyStep',
          instances,
        });
      }
      return kernel<{ dataBase64: string; mass: CadMassProperties }>({
        op: 'exportStep',
        design: prepareDesign(document),
      });
    }),
  /** Assembly analysis: transforms, joint states, diagnostics, BOM,
   * interference volumes, clearances, exploded-view transforms. */
  assemblyAnalysis: protectedProcedure
    .input(
      z.object({
        document: designInput,
        explodeFactor: num.min(0).max(10).optional(),
        clearanceThreshold: num.min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { evaluation, instances } = await assemblyRequest(
        ctx.session.user.id,
        input.document as CadDesign,
        prepareDesign,
      );
      const result = await kernel<CadRecomputeResult>({
        op: 'assembly',
        instances,
        massOnly: true,
      });
      const threshold = input.clearanceThreshold ?? 1;
      return {
        instances: evaluation.instances.map((entry) => ({
          instanceId: entry.instance.id,
          name: entry.instance.name,
          definitionId: entry.instance.definitionId,
          depth: entry.depth,
          path: entry.path,
          grounded: entry.instance.grounded ?? false,
          phantom: entry.instance.phantom ?? false,
          matrix: entry.matrix,
        })),
        joints: evaluation.joints.map((state) => ({
          jointId: state.joint.id,
          name: state.joint.name,
          type: state.joint.type,
          values: state.values,
          clamped: state.clamped,
        })),
        diagnostics: evaluation.diagnostics,
        bom: evaluation.bom,
        mass: result.mass,
        assembly: result.assembly,
        clearanceWarnings: (result.assembly?.clearances ?? []).filter(
          (entry) => entry.distance < threshold,
        ),
        exploded: explodeAssembly(evaluation, input.explodeFactor ?? 0.5),
      };
    }),
  importStep: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(200),
        dataBase64: z.string().max(MAX_STEP_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
      const result = await kernel<CadRecomputeResult & { stepBase64: string }>({
        op: 'importStep',
        dataBase64: input.dataBase64,
      });
      return { name: input.name, ...result };
    }),
  exportIges: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ input }) =>
      kernel<{ dataBase64: string; mass: CadMassProperties }>({
        op: 'exportIges',
        design: prepareDesign(input.document as CadDesign),
      }),
    ),
  importIges: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(200),
        dataBase64: z.string().max(MAX_STEP_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
      const result = await kernel<CadRecomputeResult & { igesBase64: string }>({
        op: 'importIges',
        dataBase64: input.dataBase64,
      });
      return { name: input.name, ...result };
    }),
  /** Physical material library (§10): density/strength/modulus/thermal. */
  materialLibrary: protectedProcedure.query(async () => PHYSICAL_MATERIAL_LIBRARY),
  /** Appearance library (§10): PBR colour/roughness/metalness/texture. */
  appearanceLibrary: protectedProcedure.query(async () => APPEARANCE_LIBRARY),
  /** Assign a physical material to the body or one component instance. */
  assignMaterial: protectedProcedure
    .input(
      z.object({
        document: designInput,
        materialId: z.string().min(1).max(100),
        instanceId: z.string().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document as CadDesign;
      if (!findMaterial(document, input.materialId)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `unknown CAD material ${input.materialId}`,
        });
      }
      return {
        document: input.instanceId
          ? {
              ...document,
              componentMaterialIds: {
                ...document.componentMaterialIds,
                [input.instanceId]: input.materialId,
              },
            }
          : { ...document, bodyMaterialId: input.materialId },
      };
    }),
  /** Copy a library material into the design as an editable custom. */
  copyMaterial: protectedProcedure
    .input(
      z.object({
        document: designInput,
        materialId: z.string().min(1).max(100),
        newId: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return {
          document: copyMaterialToCustom(
            input.document as CadDesign,
            input.materialId,
            input.newId,
            input.name,
          ),
        };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'material copy failed',
        });
      }
    }),
  /** Assign an appearance to the body, or override one face; clearing
   * a face override returns that face to the body appearance. */
  assignAppearance: protectedProcedure
    .input(
      z.object({
        document: designInput,
        appearanceId: z.string().min(1).max(100).optional(),
        faceIndex: z.number().int().min(0).max(10_000_000).optional(),
        clearFace: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document as CadDesign;
      if (input.clearFace && input.faceIndex !== undefined) {
        const faceAppearanceIds = { ...document.faceAppearanceIds };
        delete faceAppearanceIds[String(input.faceIndex)];
        return { document: { ...document, faceAppearanceIds } };
      }
      if (!input.appearanceId || !findAppearance(document, input.appearanceId)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `unknown CAD appearance ${input.appearanceId ?? ''}`,
        });
      }
      return {
        document:
          input.faceIndex !== undefined
            ? {
                ...document,
                faceAppearanceIds: {
                  ...document.faceAppearanceIds,
                  [String(input.faceIndex)]: input.appearanceId,
                },
              }
            : {
                ...document,
                bodyAppearanceId: input.appearanceId,
                appearanceFollowsMaterial: false,
              },
      };
    }),
  copyAppearance: protectedProcedure
    .input(
      z.object({
        document: designInput,
        appearanceId: z.string().min(1).max(100),
        newId: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200).optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: copyAppearanceToCustom(
        input.document as CadDesign,
        input.appearanceId,
        input.newId,
        input.name,
      ),
    })),
  /** Effective appearance for the body or a face (override → synced
   * material appearance → body appearance), as the viewport renders. */
  resolveAppearance: protectedProcedure
    .input(
      z.object({
        document: designInput,
        faceIndex: z.number().int().min(0).max(10_000_000).optional(),
      }),
    )
    .query(async ({ input }) => resolveAppearance(input.document as CadDesign, input.faceIndex)),
  /** Mass per entry + total + mass-weighted centroid (§10). */
  massAnalysis: protectedProcedure
    .input(
      z.object({
        document: designInput,
        entries: z
          .array(
            z.object({
              id: z.string().min(1).max(100),
              volumeMm3: num,
              centroid: z.tuple([num, num, num]).optional(),
              materialId: z.string().min(1).max(100).optional(),
            }),
          )
          .max(1000),
      }),
    )
    .query(async ({ input }) => massAnalysis(input.document as CadDesign, input.entries)),
  /** Two-point canvas calibration (§10). */
  calibrateCanvas: protectedProcedure
    .input(
      z.object({
        document: designInput,
        canvasId: z.string().min(1).max(100),
        from: num,
        to: num,
        distanceMm: num.positive(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document as CadDesign;
      const canvas = (document.canvases ?? []).find((entry) => entry.id === input.canvasId);
      if (!canvas) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown canvas ${input.canvasId}` });
      }
      try {
        const calibrated = calibrateCanvas(canvas, input.from, input.to, input.distanceMm);
        return {
          document: {
            ...document,
            canvases: (document.canvases ?? []).map((entry) =>
              entry.id === input.canvasId ? calibrated : entry,
            ),
          },
        };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'canvas calibration failed',
        });
      }
    }),

  /** Simulation study types (§11). */
  simulationStudyTypes: protectedProcedure.query(async () => SIMULATION_STUDY_TYPES),
  /** Solve one study (by id from the design, or an ad-hoc study). */
  simulationSolve: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100).optional(),
        study: simulationStudyInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const study =
        (input.study as CadSimulationStudy | undefined) ?? findStudy(document, input.studyId ?? '');
      return runStudy(ctx.session.user.id, document, study);
    }),
  /** Mesh convergence: same study at increasing refinement. */
  simulationConvergence: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100),
        divisions: z.array(z.number().int().min(2).max(14)).min(2).max(5),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const study = findStudy(document, input.studyId);
      const rows = [];
      for (const divisions of input.divisions) {
        const result = await runStudy(ctx.session.user.id, document, { ...study, divisions });
        rows.push({
          divisions,
          elements: result.mesh.elements,
          maxVonMisesMpa: result.maxVonMisesMpa ?? null,
          maxDisplacementMm: result.maxDisplacementMm ?? null,
          maxTemperatureC: result.maxTemperatureC ?? null,
        });
      }
      return rows;
    }),
  /** Headline comparison between two studies / design versions. */
  simulationCompare: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyIdA: z.string().min(1).max(100),
        studyIdB: z.string().min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const a = await runStudy(ctx.session.user.id, document, findStudy(document, input.studyIdA));
      const b = await runStudy(ctx.session.user.id, document, findStudy(document, input.studyIdB));
      return compareResults(a, b);
    }),
  /** Probe solved values at a point. */
  simulationProbe: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100),
        point: z.tuple([num, num, num]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const result = await runStudy(
        ctx.session.user.id,
        document,
        findStudy(document, input.studyId),
      );
      return probeResult(result, input.point);
    }),
  /** PDF report for a solved study (base64). */
  simulationReport: protectedProcedure
    .input(z.object({ document: designInput, studyId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) =>
      simulationReportPdf(ctx.session.user.id, input.document as CadDesign, input.studyId),
    ),
  /** Generative manufacturing methods (§12). */
  generativeMethods: protectedProcedure.query(async () => GENERATIVE_METHODS),
  /** Solve a generative study synchronously (all outcomes). */
  generativeSolve: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100).optional(),
        study: generativeStudyInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const study =
        (input.study as CadGenerativeStudy | undefined) ??
        findGenerativeStudy(document, input.studyId ?? '');
      try {
        const mesh = await generativeMesh(ctx.session.user.id, document);
        return solveGenerative({ mesh, design: document, study });
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'generative solve failed',
        });
      }
    }),
  /** Start a generative solve job: progress, cancel, outcome count. */
  generativeStart: protectedProcedure
    .input(
      z.object({
        document: designInput,
        studyId: z.string().min(1).max(100).optional(),
        study: generativeStudyInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const study = normalizeGenerativeStudy(
        (input.study as CadGenerativeStudy | undefined) ??
          findGenerativeStudy(document, input.studyId ?? ''),
      );
      const combos = generativeCombos(study);
      const job: GenerativeJob = {
        id: `gen-job-${++generativeJobCounter}`,
        userId: ctx.session.user.id,
        status: 'running',
        done: 0,
        total: combos.length,
        outcomes: [],
        cancelRequested: false,
      };
      generativeJobs.set(job.id, job);
      void (async () => {
        try {
          const mesh = await generativeMesh(job.userId, document);
          for (const combo of combos) {
            if (job.cancelRequested) {
              job.status = 'cancelled';
              return;
            }
            job.outcomes.push(
              ...solveGenerative({
                mesh,
                design: document,
                study: {
                  ...study,
                  materialCandidates: [combo.candidate],
                  manufacturing: [combo.method],
                },
              }),
            );
            job.done++;
            await new Promise((resolve) => setImmediate(resolve));
          }
          job.status = job.cancelRequested ? 'cancelled' : 'done';
        } catch (error) {
          job.status = 'failed';
          job.error = error instanceof Error ? error.message : 'generative solve failed';
        }
      })();
      return { jobId: job.id, total: job.total };
    }),
  /** Generative job status + outcomes so far. */
  generativeJob: protectedProcedure
    .input(z.object({ jobId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const job = generativeJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown job ${input.jobId}` });
      return {
        jobId: job.id,
        status: job.status,
        done: job.done,
        total: job.total,
        progress: job.total ? job.done / job.total : 1,
        outcomes: job.outcomes,
        error: job.error ?? null,
      };
    }),
  /** Cancel a running generative job (outcomes so far are kept). */
  generativeCancel: protectedProcedure
    .input(z.object({ jobId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const job = generativeJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown job ${input.jobId}` });
      job.cancelRequested = true;
      return { jobId: job.id, status: job.status };
    }),
  /** Filter a job's outcomes by mass / material / method / safety. */
  generativeFilter: protectedProcedure
    .input(
      z.object({
        jobId: z.string().min(1).max(100),
        maxMassGrams: num.min(0).optional(),
        materialId: z.string().max(100).optional(),
        method: z
          .enum([
            'additive',
            'milling-3axis',
            'milling-5axis',
            'casting',
            'die-casting',
            'unrestricted',
          ])
          .optional(),
        minSafetyFactor: num.min(0).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const job = generativeJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown job ${input.jobId}` });
      return filterOutcomes(job.outcomes, input);
    }),
  /** Mass vs stiffness vs cost scatter for a job's outcomes. */
  generativeScatter: protectedProcedure
    .input(z.object({ jobId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const job = generativeJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown job ${input.jobId}` });
      return outcomeScatter(job.outcomes);
    }),
  /** Insert an outcome as editable solid features (grouped) in the design. */
  generativeOutcomeToDesign: protectedProcedure
    .input(
      z.object({
        document: designInput,
        jobId: z.string().min(1).max(100),
        outcomeId: z.string().min(1).max(300),
        threshold: num.min(0).max(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const job = generativeJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown job ${input.jobId}` });
      const outcome = job.outcomes.find((entry) => entry.id === input.outcomeId);
      if (!outcome)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown outcome ${input.outcomeId}` });
      const document = input.document as CadDesign;
      const stamp = Date.now().toString(36);
      const features = outcomeToFeatures(outcome, input.threshold ?? 0.5, `generative-${stamp}`);
      if (!features.length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'outcome has no kept material' });
      return {
        document: {
          ...document,
          features: [...document.features, ...features],
          featureGroups: [
            ...(document.featureGroups ?? []),
            {
              id: `generative-group-${stamp}`,
              name: `Generative ${outcome.materialName} ${outcome.method}`,
              featureIds: features.map((feature) => feature.id),
            },
          ],
          bodyMaterialId: outcome.materialId,
        } as CadDesign,
        featureCount: features.length,
      };
    }),
  /** CAM tool/machine/post library + cutting presets (§13). */
  camLibrary: protectedProcedure.query(async () => ({
    tools: CAM_TOOL_LIBRARY,
    machines: CAM_MACHINES,
    cuttingPresets: CAM_CUTTING_PRESETS,
    posts: ['fanuc', 'haas', 'mazak', 'grbl', 'marlin'],
    additiveMachines: ADDITIVE_MACHINES,
    cuttingProcesses: CUTTING_PROCESSES,
  })),
  /** Additive build: orientation optimisation, supports, slicing,
   * estimates and a 3MF package (part + supports) as base64. */
  camAdditive: protectedProcedure
    .input(
      z.object({
        machineId: z.string().min(1).max(100),
        shape: z.object({
          kind: z.enum(['box', 'cylinder', 'sphere', 'heightfield']),
          sizeMm: z.tuple([num.positive(), num.positive(), num.positive()]),
          surface: camSurfaceInput.optional(),
        }),
        materialId: z.string().min(1).max(100).optional(),
        layerHeightMm: num.positive().optional(),
        orientationId: z.string().min(1).max(100).optional(),
        supportAngleDeg: num.min(5).max(85).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const build = additiveBuild(input);
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (const [path, content] of Object.entries(build.threeMfParts)) zip.file(path, content);
      const threeMfBase64 = await zip.generateAsync({ type: 'base64' });
      const { threeMfParts: _parts, ...summary } = build;
      return { ...summary, threeMfBase64 };
    }),
  /** Laser/plasma/waterjet cutting toolpath with kerf compensation,
   * plus optional sheet nesting (incl. sheet-metal flat patterns). */
  camCutting: protectedProcedure
    .input(
      z.object({
        process: z.enum(['laser', 'plasma', 'waterjet']),
        materialId: z.string().min(1).max(100),
        thicknessMm: num.positive(),
        profiles: z
          .array(z.object({ geometry: camGeometryInput, hole: z.boolean().optional() }))
          .max(500),
        nesting: z
          .object({
            sheetWidthMm: num.positive(),
            sheetHeightMm: num.positive(),
            spacingMm: num.min(0).optional(),
            marginMm: num.min(0).optional(),
            parts: z
              .array(
                z.object({
                  id: z.string().min(1).max(100),
                  name: z.string().max(200).optional(),
                  widthMm: num.positive(),
                  heightMm: num.positive(),
                  quantity: z.number().int().min(1).max(1000).optional(),
                  allowRotate: z.boolean().optional(),
                }),
              )
              .max(500),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      cutting: cuttingToolpath(input),
      nesting: input.nesting ? nestParts(input.nesting) : null,
    })),
  /** Inspection: measured-point deviation vs the target surface and
   * in-process stock verification after each operation. */
  camInspection: protectedProcedure
    .input(
      z.object({
        document: designInput,
        setupId: z.string().min(1).max(100).optional(),
        setup: camSetupInput.optional(),
        surface: camSurfaceInput,
        measuredPoints: z
          .array(z.tuple([num, num, num]))
          .max(10000)
          .optional(),
        toleranceMm: num.positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const setup =
        (input.setup as CadCamSetup | undefined) ?? findCamSetup(document, input.setupId ?? '');
      const { result } = await runCamGenerate(ctx.session.user.id, document, setup);
      const stock = result.stockBounds;
      return {
        stockVerification: stockVerification({
          result,
          stockBounds: stock,
          surface: input.surface,
        }),
        deviation: input.measuredPoints?.length
          ? inspectionDeviation({
              surface: input.surface,
              bounds: {
                minX: stock.min[0],
                minY: stock.min[1],
                maxX: stock.max[0],
                maxY: stock.max[1],
              },
              baseZMm: input.surface.baseZMm ?? stock.min[2],
              measuredPoints: input.measuredPoints,
              toleranceMm: input.toleranceMm,
            })
          : null,
      };
    }),
  /** Work-offset update from nominal vs probed touch points. */
  camProbeOffset: protectedProcedure
    .input(
      z.object({
        nominal: z
          .array(z.tuple([num, num, num]))
          .min(1)
          .max(1000),
        measured: z
          .array(z.tuple([num, num, num]))
          .min(1)
          .max(1000),
      }),
    )
    .mutation(async ({ input }) => probeWorkOffsetUpdate(input)),
  /** Generate toolpaths for a setup (also reports stale state). */
  camGenerate: protectedProcedure
    .input(
      z.object({
        document: designInput,
        setupId: z.string().min(1).max(100).optional(),
        setup: camSetupInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const setup =
        (input.setup as CadCamSetup | undefined) ?? findCamSetup(document, input.setupId ?? '');
      const { result, modelBounds } = await runCamGenerate(ctx.session.user.id, document, setup);
      return {
        result,
        modelBounds,
        stale: camSetupStale(setup, camToolsForDesign(document), modelBounds),
      };
    }),
  /** Start a CAM generation job: progress per operation, cancel. */
  camStart: protectedProcedure
    .input(
      z.object({
        document: designInput,
        setupId: z.string().min(1).max(100).optional(),
        setup: camSetupInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const setup =
        (input.setup as CadCamSetup | undefined) ?? findCamSetup(document, input.setupId ?? '');
      const active = setup.operations.filter((op) => !op.suppressed);
      const job: CamJob = {
        id: `cam-job-${++camJobCounter}`,
        userId: ctx.session.user.id,
        status: 'running',
        done: 0,
        total: Math.max(active.length, 1),
        result: null,
        cancelRequested: false,
      };
      camJobs.set(job.id, job);
      void (async () => {
        try {
          const modelBounds = await camModelBounds(job.userId, document);
          for (let i = 1; i <= active.length; i++) {
            if (job.cancelRequested) {
              job.status = 'cancelled';
              return;
            }
            job.result = generateCamToolpaths({
              design: document,
              setup: { ...setup, operations: active.slice(0, i) },
              modelBounds,
            });
            job.done = i;
            await new Promise((resolve) => setImmediate(resolve));
          }
          if (!job.result)
            job.result = generateCamToolpaths({ design: document, setup, modelBounds });
          job.done = job.total;
          job.status = job.cancelRequested ? 'cancelled' : 'done';
        } catch (error) {
          job.status = 'failed';
          job.error = error instanceof Error ? error.message : 'CAM generation failed';
        }
      })();
      return { jobId: job.id, total: job.total };
    }),
  camJob: protectedProcedure
    .input(z.object({ jobId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const job = camJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown job ${input.jobId}` });
      return {
        jobId: job.id,
        status: job.status,
        done: job.done,
        total: job.total,
        progress: job.total ? job.done / job.total : 1,
        result: job.result,
        error: job.error ?? null,
      };
    }),
  camCancel: protectedProcedure
    .input(z.object({ jobId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const job = camJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: `unknown job ${input.jobId}` });
      job.cancelRequested = true;
      return { jobId: job.id, status: job.status };
    }),
  /** Stock-removal simulation with gouge/collision checks. */
  camSimulate: protectedProcedure
    .input(
      z.object({
        document: designInput,
        setupId: z.string().min(1).max(100).optional(),
        setup: camSetupInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const setup =
        (input.setup as CadCamSetup | undefined) ?? findCamSetup(document, input.setupId ?? '');
      const { result, modelBounds } = await runCamGenerate(ctx.session.user.id, document, setup);
      return {
        result,
        simulation: simulateCamToolpaths({ design: document, setup, result, modelBounds }),
      };
    }),
  /** Post-process a setup to G-code for a controller. */
  camPost: protectedProcedure
    .input(
      z.object({
        document: designInput,
        setupId: z.string().min(1).max(100).optional(),
        setup: camSetupInput.optional(),
        postId: z.enum(['fanuc', 'haas', 'mazak', 'grbl', 'marlin']).optional(),
        programNumber: z.number().int().min(1).max(99999).optional(),
        comments: z.boolean().optional(),
        toolChange: z.enum(['auto', 'manual', 'none']).optional(),
        coolant: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const setup =
        (input.setup as CadCamSetup | undefined) ?? findCamSetup(document, input.setupId ?? '');
      const { result } = await runCamGenerate(ctx.session.user.id, document, setup);
      return {
        ...postProcessCam({
          setup,
          result,
          options: {
            postId: input.postId,
            programNumber: input.programNumber,
            comments: input.comments,
            toolChange: input.toolChange,
            coolant: input.coolant,
          },
        }),
        totalTimeSeconds: result.totalTimeSeconds,
      };
    }),
  /** HTML setup sheet (tools, operations, times, simulation). */
  camSetupSheet: protectedProcedure
    .input(
      z.object({
        document: designInput,
        setupId: z.string().min(1).max(100).optional(),
        setup: camSetupInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const setup =
        (input.setup as CadCamSetup | undefined) ?? findCamSetup(document, input.setupId ?? '');
      const sheet = await camSetupSheetForExport(ctx.session.user.id, document, setup);
      return { html: sheet.html };
    }),
  /** Import a tool-library JSON file into custom tools. */
  camImportTools: protectedProcedure
    .input(z.object({ json: z.string().min(2).max(2_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return { tools: importCamTools(input.json) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'tool import failed',
        });
      }
    }),
  /** Export the design's tools (library + custom) as JSON. */
  camExportTools: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ input }) => ({
      json: exportCamTools(camToolsForDesign(input.document as CadDesign)),
    })),
  /** Drawing library: sheet presets, GD&T symbols, standards (§14). */
  drawingLibrary: protectedProcedure.query(async () => ({
    sheetPresets: DRAWING_SHEET_PRESETS,
    gdtSymbols: DRAWING_GDT_SYMBOLS,
    standards: ['ISO', 'ASME'],
    viewKinds: [
      'base',
      'projected',
      'section',
      'detail',
      'auxiliary',
      'break',
      'broken-out-section',
      'exploded',
      'flat-pattern',
    ],
    exportFormats: ['svg', 'dxf', 'pdf'],
  })),
  /**
   * Generate (update) a drawing: recompute the model, project every
   * view, render sheets + tables, report out-of-date state. Returns
   * the drawing stamped with the current model hash.
   */
  drawingGenerate: protectedProcedure
    .input(
      z.object({
        document: designInput,
        drawing: drawingInput.optional(),
        drawingId: z.string().min(1).max(100).optional(),
        designName: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const drawing = findDrawing(
        document,
        input.drawing as CadDrawing | undefined,
        input.drawingId,
      );
      const { result, warning } = await recomputeForDrawing(ctx.session.user.id, document);
      const generated = generateDrawing({
        design: document,
        drawing,
        result,
        designName: input.designName,
      });
      if (warning) generated.warnings.push(warning);
      return {
        generated,
        sheetsSvg: generated.sheets.map((sheet) => drawingSheetToSvg(sheet)),
        updatedDrawing: {
          ...drawing,
          generatedHash: generated.modelHash,
          generatedAt: new Date().toISOString(),
        },
      };
    }),
  /** Export a generated drawing sheet as SVG / layered DXF / PDF. */
  drawingExport: protectedProcedure
    .input(
      z.object({
        document: designInput,
        drawing: drawingInput.optional(),
        drawingId: z.string().min(1).max(100).optional(),
        designName: z.string().max(200).optional(),
        format: z.enum(['svg', 'dxf', 'pdf']),
        sheetIndex: z.number().int().min(0).max(49).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const drawing = findDrawing(
        document,
        input.drawing as CadDrawing | undefined,
        input.drawingId,
      );
      const { result } = await recomputeForDrawing(ctx.session.user.id, document);
      const generated = generateDrawing({
        design: document,
        drawing,
        result,
        designName: input.designName,
      });
      const sheetIndex = input.sheetIndex ?? 0;
      const sheet = generated.sheets[sheetIndex];
      if (!sheet) throw new TRPCError({ code: 'NOT_FOUND', message: `no sheet ${sheetIndex}` });
      if (input.format === 'svg')
        return {
          filename: `${drawing.name}-${sheet.name}.svg`,
          mime: 'image/svg+xml',
          content: drawingSheetToSvg(sheet),
          base64: null,
        };
      if (input.format === 'dxf')
        return {
          filename: `${drawing.name}-${sheet.name}.dxf`,
          mime: 'application/dxf',
          content: drawingToDxf(generated, sheetIndex),
          base64: null,
        };
      return {
        filename: `${drawing.name}.pdf`,
        mime: 'application/pdf',
        content: null,
        base64: Buffer.from(drawingToPdf(generated)).toString('base64'),
      };
    }),
  /** Renumber balloon annotations to match BOM item order. */
  drawingRenumberBalloons: protectedProcedure
    .input(
      z.object({
        document: designInput,
        drawing: drawingInput.optional(),
        drawingId: z.string().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const drawing = findDrawing(
        document,
        input.drawing as CadDrawing | undefined,
        input.drawingId,
      );
      const { result } = await recomputeForDrawing(ctx.session.user.id, document);
      const generated = generateDrawing({ design: document, drawing, result });
      return { drawing: renumberBalloons(drawing, generated.bom), bom: generated.bom };
    }),
  /** 1:1 print scale verification from the calibration bar. */
  drawingPrintCheck: protectedProcedure
    .input(z.object({ expectedMm: num.positive(), measuredMm: num.positive() }))
    .mutation(async ({ input }) => verifyPrintScale(input)),

  /** Render library: environments, resolution presets (§15). */
  renderLibrary: protectedProcedure.query(async () => ({
    environments: RENDER_ENVIRONMENTS.map(({ id, name }) => ({ id, name })),
    resolutionPresets: RENDER_RESOLUTION_PRESETS,
    defaultScene: defaultRenderScene(),
  })),
  /** Render one scene server-side (preview or final, same engine). */
  renderScene: protectedProcedure
    .input(
      z.object({
        document: designInput,
        scene: renderSceneInput.optional(),
        sceneId: z.string().min(1).max(100).optional(),
        designName: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const scene = findRenderScene(
        document,
        input.scene as CadRenderScene | undefined,
        input.sceneId,
      );
      const { result, warning } = await recomputeForDrawing(ctx.session.user.id, document);
      const rendered = await renderDesignPng(document, ensureRenderMesh(result), scene);
      const { rgba: _rgba, ...rest } = rendered;
      return {
        ...rest,
        filename: `${input.designName ?? 'design'}-${scene.name}.png`,
        fovDeg: focalLengthToFovDeg(scene.camera.focalLengthMm),
        warning,
        galleryEntry: {
          id: `render-${Date.now().toString(36)}`,
          name: `${input.designName ?? 'Design'} — ${scene.name}`,
          sceneName: scene.name,
          width: rendered.width,
          height: rendered.height,
          createdAt: new Date().toISOString(),
          dataUrl:
            rendered.base64.length <= 1_400_000
              ? `data:image/png;base64,${rendered.base64}`
              : undefined,
        },
      };
    }),
  /** Batch render queue: multiple scenes/views, progress + cancel. */
  renderStart: protectedProcedure
    .input(
      z.object({
        document: designInput,
        scenes: z.array(renderSceneInput).min(1).max(24).optional(),
        sceneIds: z.array(z.string().min(1).max(100)).max(24).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const scenes =
        (input.scenes as CadRenderScene[] | undefined) ??
        (input.sceneIds?.length
          ? input.sceneIds.map((id) => findRenderScene(document, undefined, id))
          : (document.renderScenes ?? [defaultRenderScene()]));
      const { result } = await recomputeForDrawing(ctx.session.user.id, document);
      const job = {
        id: `render-job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        userId: ctx.session.user.id,
        status: 'running' as const,
        progress: 0,
        total: scenes.length,
        completed: 0,
        cancelled: false,
        results: [],
      };
      cadRenderJobs.set(job.id, job);
      void runRenderQueue(job, document, ensureRenderMesh(result), scenes);
      return { jobId: job.id, total: job.total };
    }),
  renderJob: protectedProcedure
    .input(z.object({ jobId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const job = cadRenderJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'render job not found' });
      return {
        status: job.status,
        progress: job.progress,
        total: job.total,
        completed: job.completed,
        error: job.error ?? null,
        results: job.status === 'done' || job.status === 'cancelled' ? job.results : [],
      };
    }),
  renderCancel: protectedProcedure
    .input(z.object({ jobId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const job = cadRenderJobs.get(input.jobId);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'render job not found' });
      job.cancelled = true;
      return { jobId: job.id, cancelling: true };
    }),
  /** Turntable: frame sequence zip or MP4/WebM video. */
  renderTurntable: protectedProcedure
    .input(
      z.object({
        document: designInput,
        scene: renderSceneInput.optional(),
        sceneId: z.string().min(1).max(100).optional(),
        frames: z.number().int().min(2).max(120).optional(),
        format: z.enum(['mp4', 'webm', 'png-sequence']).optional(),
        width: z.number().int().min(64).max(1280).optional(),
        height: z.number().int().min(64).max(1280).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const scene = findRenderScene(
        document,
        input.scene as CadRenderScene | undefined,
        input.sceneId,
      );
      const { result, warning } = await recomputeForDrawing(ctx.session.user.id, document);
      const turntable = await renderTurntable(
        document,
        ensureRenderMesh(result),
        scene,
        input.frames ?? 36,
        input.format ?? 'mp4',
        input.width ?? 640,
        input.height ?? 400,
      );
      return { ...turntable, warning };
    }),
  /** Sample a storyboard at a time (transforms/explode/camera/joints). */
  animationSample: protectedProcedure
    .input(
      z.object({
        document: designInput,
        storyboard: storyboardInput.optional(),
        storyboardId: z.string().min(1).max(100).optional(),
        timeSec: num.min(0).max(600),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const storyboard = findStoryboard(
        document,
        input.storyboard as CadStoryboard | undefined,
        input.storyboardId,
      );
      const sample = sampleStoryboard(storyboard, input.timeSec);
      const { result } = await recomputeForDrawing(ctx.session.user.id, document);
      const centres = instanceCentres(result);
      return {
        sample,
        explodeOffsets: explodeOffsets(centres, sample.explodeFactor),
        instances: centres,
      };
    }),
  /** Render one animation frame at a storyboard time. */
  animationFrame: protectedProcedure
    .input(
      z.object({
        document: designInput,
        scene: renderSceneInput.optional(),
        sceneId: z.string().min(1).max(100).optional(),
        storyboard: storyboardInput.optional(),
        storyboardId: z.string().min(1).max(100).optional(),
        timeSec: num.min(0).max(600),
        width: z.number().int().min(64).max(1920).optional(),
        height: z.number().int().min(64).max(1920).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const scene = findRenderScene(
        document,
        input.scene as CadRenderScene | undefined,
        input.sceneId,
      );
      const storyboard = findStoryboard(
        document,
        input.storyboard as CadStoryboard | undefined,
        input.storyboardId,
      );
      const { result, warning } = await recomputeForDrawing(ctx.session.user.id, document);
      const meshResult = ensureRenderMesh(result);
      const options = storyboardRenderOptions(storyboard, meshResult, input.timeSec);
      const rendered = await renderDesignPng(
        document,
        meshResult,
        {
          ...scene,
          resolution: {
            preset: 'custom',
            width: input.width ?? 640,
            height: input.height ?? 400,
          },
          samples: 1,
        },
        options,
      );
      const { rgba: _rgba, ...rest } = rendered;
      return { ...rest, sample: options.sample, warning };
    }),
  /** Publish a storyboard as MP4/WebM. */
  animationPublish: protectedProcedure
    .input(
      z.object({
        document: designInput,
        scene: renderSceneInput.optional(),
        sceneId: z.string().min(1).max(100).optional(),
        storyboard: storyboardInput.optional(),
        storyboardId: z.string().min(1).max(100).optional(),
        format: z.enum(['mp4', 'webm']).optional(),
        width: z.number().int().min(64).max(1280).optional(),
        height: z.number().int().min(64).max(1280).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const scene = findRenderScene(
        document,
        input.scene as CadRenderScene | undefined,
        input.sceneId,
      );
      const storyboard = findStoryboard(
        document,
        input.storyboard as CadStoryboard | undefined,
        input.storyboardId,
      );
      const { result, warning } = await recomputeForDrawing(ctx.session.user.id, document);
      const published = await publishStoryboard(
        document,
        ensureRenderMesh(result),
        scene,
        storyboard,
        input.format ?? 'mp4',
        input.width ?? 640,
        input.height ?? 400,
      );
      return { ...published, warning };
    }),
  /** Capture current joint values as a storyboard action. */
  animationCaptureJoint: protectedProcedure
    .input(
      z.object({
        document: designInput,
        jointId: z.string().min(1).max(100),
        startSec: num.min(0).max(600).optional(),
        durationSec: num.min(0.1).max(600).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const action = captureJointAction(
        input.document as CadDesign,
        input.jointId,
        `action-${Date.now().toString(36)}`,
        input.startSec ?? 0,
        input.durationSec ?? 2,
      );
      if (!action) throw new TRPCError({ code: 'NOT_FOUND', message: 'joint not found' });
      return { action };
    }),
  sheetMetalRules: protectedProcedure.query(async () => SHEET_METAL_RULE_LIBRARY),
  sheetMetalFlatPattern: protectedProcedure
    .input(
      z.object({
        document: designInput,
        stockWidth: num.positive().optional(),
        stockHeight: num.positive().optional(),
        nestGap: num.min(0).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        const pattern = sheetMetalFlatPattern(prepareDesign(input.document as CadDesign));
        return {
          ...pattern,
          nesting:
            input.stockWidth && input.stockHeight
              ? nestFlatPattern(pattern, input.stockWidth, input.stockHeight, input.nestGap ?? 5)
              : null,
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'flat pattern failed',
        });
      }
    }),

  /** Electronics integration (§16): linked PCB, fit, cooling, ECAD. */
  electronicsScope: protectedProcedure.query(async () => ({ scope: ELECTRONICS_SCOPE })),
  electronicsImportBoard: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(200),
        boardText: z.string().min(1).max(8_000_000),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return { link: linkFromBoard(parseBoard(input.boardText), input.name) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'board parse failed',
        });
      }
    }),
  electronicsOutline: protectedProcedure
    .input(
      z.object({
        document: designInput,
        source: z.enum(['sketch', 'body-face']),
        sketchId: z.string().max(100).optional(),
        insetMm: num.min(0).max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      if (input.source === 'sketch') {
        const sketch = document.features.find(
          (f) => f.kind === 'sketch' && (!input.sketchId || f.id === input.sketchId),
        );
        if (!sketch || sketch.kind !== 'sketch')
          throw new TRPCError({ code: 'NOT_FOUND', message: 'design has no sketch' });
        return { outline: outlineFromSketch(sketch.entities), source: 'sketch' as const };
      }
      const bounds = await camModelBounds(ctx.session.user.id, document);
      if (!bounds)
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: 'model bounds unavailable (kernel); outline from a sketch instead',
        });
      return {
        outline: outlineFromBodyFace(bounds, input.insetMm ?? 0),
        source: 'body-face' as const,
      };
    }),
  electronicsFit: protectedProcedure
    .input(
      z.object({
        document: designInput,
        link: electronicsLinkInput.optional(),
        linkId: z.string().max(100).optional(),
        enclosure: z
          .object({ min: z.tuple([num, num, num]), max: z.tuple([num, num, num]) })
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      const link = input.link
        ? normalizeElectronicsLink(input.link as never)
        : findElectronicsLink(document, input.linkId);
      if (!link) throw new TRPCError({ code: 'NOT_FOUND', message: 'design has no PCB link' });
      const enclosure =
        input.enclosure ?? (await camModelBounds(ctx.session.user.id, document)) ?? null;
      return { report: enclosureFit(link, enclosure), enclosure };
    }),
  electronicsPullOutline: protectedProcedure
    .input(
      z.object({
        link: electronicsLinkInput,
        previousOutline: z
          .array(z.tuple([num, num]))
          .min(3)
          .max(2000),
      }),
    )
    .mutation(async ({ input }) =>
      pullOutlineToBoard(normalizeElectronicsLink(input.link as never), input.previousOutline),
    ),
  electronicsCooling: protectedProcedure
    .input(z.object({ link: electronicsLinkInput }))
    .mutation(async ({ input }) => ({
      study: coolingStudy(normalizeElectronicsLink(input.link as never)),
    })),
  electronicsExchange: protectedProcedure
    .input(
      z.object({
        link: electronicsLinkInput,
        boardText: z.string().max(8_000_000).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const link = normalizeElectronicsLink(input.link as never);
      return ecadExchange(link, input.boardText ? parseBoard(input.boardText) : null);
    }),
  /** Customisation (§17): catalogue, preferences, add-ins, script. */
  customisationCatalogue: protectedProcedure.query(async () => ({
    commands: CAD_COMMANDS,
    workspaces: CAD_WORKSPACES,
    mousePresets: MOUSE_PRESETS,
    defaults: defaultCustomisation(),
    scriptHelp: CAD_SCRIPT_HELP,
  })),
  customisationNormalize: protectedProcedure
    .input(
      z.object({
        customisation: customisationInput.optional(),
        bindingOverrides: z.record(z.string().max(100), z.string().max(60)).optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      customisation: normalizeCustomisation(input.customisation as never),
      conflicts: cadBindingConflicts(input.bindingOverrides ?? {}),
    })),
  customisationAddIn: protectedProcedure
    .input(z.object({ manifestText: z.string().min(1).max(200_000) }))
    .mutation(async ({ input }) => parseAddInManifest(input.manifestText)),
  scriptRun: protectedProcedure
    .input(
      z.object({
        document: designInput,
        script: z.string().min(1).max(200_000),
        recordMacro: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const result = runCadScript(input.document as CadDesign, input.script);
      if (input.recordMacro && result.operations.length) {
        const customisation = normalizeCustomisation(result.design.customisation);
        customisation.macro = [
          ...customisation.macro,
          ...result.operations.map((script) => ({
            commandId: 'cad.script',
            script,
            at: new Date().toISOString(),
          })),
        ];
        result.design.customisation = customisation;
      }
      return result;
    }),
  macroScript: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ input }) => ({
      script: macroToScript(normalizeCustomisation((input.document as CadDesign).customisation)),
    })),
  batchPlan: protectedProcedure
    .input(z.object({ document: designInput, designName: z.string().trim().min(1).max(200) }))
    .mutation(async ({ input }) => batchPlan(input.document as CadDesign, input.designName)),
  /** Accessibility (§18) + i18n foundations (§19). */
  accessibilityCatalogue: protectedProcedure.query(async () => ({
    defaults: DEFAULT_CAD_ACCESSIBILITY,
    colourMaps: CAD_COLOUR_MAPS,
    states: CAD_STATE_DESCRIPTORS,
    terminology: CAD_TERMINOLOGY,
    keyboardHelp: CAD_KEYBOARD_HELP,
    highContrastViewport: HIGH_CONTRAST_VIEWPORT,
  })),
  accessibilityNormalize: protectedProcedure
    .input(z.object({ accessibility: accessibilityInput.optional() }))
    .mutation(async ({ input }) => ({
      accessibility: normalizeCadAccessibility(input.accessibility),
    })),
  accessibilityTree: protectedProcedure
    .input(z.object({ document: designInput, locale: z.string().max(20).optional() }))
    .mutation(async ({ input }) => ({
      items: accessibleCadTree(input.document as CadDesign, normalizeCadLocale(input.locale)),
    })),
  accessibilityAnnounce: protectedProcedure
    .input(
      z.object({
        locale: z.string().max(20).optional(),
        event: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('feature-created'), name: z.string().max(200) }),
          z.object({ kind: z.literal('feature-deleted'), name: z.string().max(200) }),
          z.object({
            kind: z.literal('feature-suppressed'),
            name: z.string().max(200),
            suppressed: z.boolean(),
          }),
          z.object({
            kind: z.literal('recompute-ok'),
            featureCount: z.number().int().min(0).max(100000),
          }),
          z.object({ kind: z.literal('recompute-error'), message: z.string().max(1000) }),
          z.object({
            kind: z.literal('solver-state'),
            status: z.enum([
              'fully-constrained',
              'under-constrained',
              'redundant',
              'conflicting',
              'error',
              'warning',
              'suppressed',
              'hidden',
              'driven',
              'ok',
            ]),
            dof: z.number().int().min(0).max(100000),
          }),
          z.object({ kind: z.literal('selection'), name: z.string().max(200) }),
        ]),
      }),
    )
    .mutation(async ({ input }) => cadAnnouncement(input.event, normalizeCadLocale(input.locale))),
  accessibilityFormat: protectedProcedure
    .input(
      z.object({
        locale: z.string().max(20).optional(),
        value: num.optional(),
        unit: z.string().max(20).optional(),
        precision: z.number().int().min(0).max(6).optional(),
        dimensionName: z.string().max(100).optional(),
        count: z.number().int().min(0).max(1000000).optional(),
        noun: z.enum(['body', 'feature', 'version', 'component']).optional(),
        date: z.string().max(50).optional(),
        colourMap: z.enum(['viridis', 'cividis', 'monochrome']).optional(),
        legendMin: num.optional(),
        legendMax: num.optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const locale = normalizeCadLocale(input.locale);
      return {
        locale,
        number:
          input.value === undefined
            ? null
            : formatCadNumber(input.value, locale, {
                ...(input.precision === undefined ? {} : { precision: input.precision }),
                ...(input.unit ? { unit: input.unit } : {}),
              }),
        dimension:
          input.value === undefined || !input.dimensionName
            ? null
            : dimensionLabel(
                input.dimensionName,
                input.value,
                input.unit ?? 'mm',
                locale,
                input.precision ?? 2,
              ),
        count:
          input.count === undefined
            ? null
            : formatCadCount(input.count, input.noun ?? 'feature', locale),
        date: input.date ? formatCadDate(input.date, locale) : null,
        legend: colourMapLegend(
          input.colourMap ?? 'viridis',
          input.legendMin ?? 0,
          input.legendMax ?? 100,
          input.unit ?? '',
          locale,
        ),
      };
    }),
  accessibilityContrast: protectedProcedure
    .input(
      z.object({
        background: z.string().max(40),
        edge: z.string().max(40),
        face: z.string().max(40),
        highlight: z.string().max(40),
        text: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ input }) => viewportContrastCheck(input)),
  /** Verification harness (§20): fixture corpus, feature matrix and
   * named harnesses with stated tolerances. Catalogue is kernel-free. */
  verificationCatalogue: protectedProcedure.query(async () => verificationCatalogue()),
  verificationRun: protectedProcedure
    .input(
      z.object({
        harnesses: z
          .array(
            z.enum([
              'fixtures',
              'mass',
              'step',
              'feature-matrix',
              'assembly',
              'sheet-metal',
              'simulation',
              'cam',
              'drawing',
              'sketch-solver',
            ]),
          )
          .max(10)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const wanted = (id: CadHarnessId) => !input.harnesses || input.harnesses.includes(id);
      const checks: CadVerificationCheck[] = runPureVerification(input.harnesses);
      const kernelAvailable = cadKernelInstalled();
      if (kernelAvailable && (wanted('fixtures') || wanted('mass'))) {
        for (const fixture of CAD_FIXTURES) {
          const result = await kernel<CadRecomputeResult>({
            op: 'recompute',
            design: prepareDesign(fixture.design),
          });
          checks.push(...compareMassProperties(fixture, result.mass));
        }
      }
      if (kernelAvailable && wanted('feature-matrix')) {
        for (const entry of CAD_FEATURE_MATRIX) {
          const result = await kernel<CadRecomputeResult>({
            op: 'recompute',
            design: prepareDesign(entry.design),
          });
          checks.push(compareFeatureMatrix(entry, result.mass));
        }
      }
      if (kernelAvailable && wanted('step')) {
        const bracket = CAD_FIXTURES[0];
        const exported = await kernel<{ dataBase64: string; mass: CadMassProperties }>({
          op: 'exportStep',
          design: prepareDesign(bracket.design),
        });
        const imported = await kernel<CadRecomputeResult>({
          op: 'importStep',
          dataBase64: exported.dataBase64,
        });
        checks.push(...compareStepRoundTrip(exported.mass, imported.mass));
      }
      if (kernelAvailable && wanted('assembly')) {
        const overlapping: CadDesign = {
          version: 1,
          units: 'mm',
          features: [],
          componentDefinitions: [
            {
              id: 'plate',
              name: 'Plate',
              features: [
                {
                  id: 'p',
                  kind: 'primitive',
                  name: 'Plate body',
                  shape: 'box',
                  size: [40, 20, 4],
                  origin: [0, 0, 2],
                  operation: 'new',
                },
              ],
            },
          ],
          components: [
            {
              id: 'a',
              name: 'Plate A',
              definitionId: 'plate',
              grounded: true,
              transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
            },
            {
              id: 'b',
              name: 'Plate B',
              definitionId: 'plate',
              transform: { translation: [20, 0, 2], rotation: [0, 0, 0] },
            },
          ],
        };
        const { instances } = await assemblyRequest(
          ctx.session.user.id,
          overlapping,
          prepareDesign,
        );
        const result = await kernel<CadRecomputeResult>({
          op: 'assembly',
          instances,
          massOnly: true,
        });
        const volume = result.assembly?.interference[0]?.volume ?? 0;
        checks.push({
          id: 'assembly.kernel-interference',
          harness: 'assembly',
          label: 'Kernel interference volume of overlapping plates',
          pass: Math.abs(volume - 800) <= 0.8,
          expected: 800,
          actual: Math.round(volume * 1e6) / 1e6,
          tolerance: '±0.1% relative',
          detail: 'OCCT compound interference, analytic overlap 20×20×2 mm',
        });
      }
      return verificationReport(checks, kernelAvailable);
    }),
  /** Documents & projects (§1): templates, library, properties,
   * settings, projects/folders, trash, recovery. */
  documents: cadDocumentsRouter,
  /** Versioning & branching (§1): versions, branch/merge, reference pins. */
  versioning: cadVersioningRouter,
  /** Collaboration (§1): shares, links, presence, comments, lock, offline sync. */
  collaboration: cadCollaborationRouter,
  import: cadImportRouter,
  /** Viewport/navigation/selection (§2): views, display, section,
   * visibility, selection sets, measure/inspect. */
  viewport: cadViewportRouter,
  /** Sketch geometry (§3): builders, transforms, health, snaps. */
  sketch: cadSketchRouter,
  /** Hole + thread depth (§4): catalogue, resolution, hole plans. */
  holeThread: cadHoleThreadRouter,
  /** Fillet + chamfer dress-up depth (§4): catalogue, resolution. */
  dressUp: cadDressUpRouter,
  /** Patterns & mirror depth (§4): catalogue, resolution. */
  pattern: cadPatternRouter,
  /** Bodies & components in modelling (§4): records, conversion,
   * active/ground/rigid groups, origins, per-body properties. */
  bodies: cadBodiesRouter,
  modify: cadModifyRouter,
  /** Surface depth (§5): catalogue, resolution, continuity analysis. */
  surface: cadSurfaceRouter,
  /** Surfaces (§5): creation + boundary editing catalogue/resolution. */
  surfaces: cadSurfacesRouter,
  /** Form / T-spline sculpting (§6): catalogue, resolution, analysis,
   * primitives, edit, topology, validate. */
  form: cadFormRouter,
  /** History depth (§9): reorder/edit/repair/timeline/capture/sync. */
  history: cadHistoryRouter,
  /** Export breadth (§1): STEP/IGES/meshes, selection, batch, BOM,
   * parameters, sketch/flat DXF, CAM/simulation/drawing reports. */
  export: createCadExportRouter({
    prepareDesign,
    drawingPdf: drawingPdfForExport,
    simulationReport: simulationReportPdf,
    camSetupSheet: async (userId, document, setupId) =>
      camSetupSheetForExport(
        userId,
        document,
        setupId
          ? findCamSetup(document, setupId)
          : (document.camSetups?.[0] ?? findCamSetup(document, '')),
      ),
  }),
  modify: cadModifyRouter,
  /** Surface depth (§5): catalogue, resolution, continuity analysis. */

  /** Surface depth (§5): catalogue, resolution, continuity analysis. */
  surface: cadSurfaceRouter,
  /** Form / T-spline sculpting (§6): catalogue, resolution, analysis,
   * primitives, edit, topology, validate. */

  /** Form / T-spline sculpting (§6): primitives, edit, topology, validate. */
  form: cadFormRouter,
  /** History depth (§9): reorder/edit/repair/timeline/capture/sync. */

  /** History depth (§9): reorder/edit/repair/timeline/capture/sync. */
  history: cadHistoryRouter,
});
