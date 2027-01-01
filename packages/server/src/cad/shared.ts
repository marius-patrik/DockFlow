/** Shared helpers/inputs for the cad router parts (split from ../cad.ts). */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { normalizeStoryboard } from '@dockflow/plugin-cad/functions/animation';
import type {
  CadCamBounds,
  CadCamResult,
  CadCamSetup,
  CadConstraint,
  CadDesign,
  CadDrawing,
  CadGenerativeOutcome,
  CadGenerativeStudy,
  CadRecomputeResult,
  CadRenderScene,
  CadSimulationStudy,
  CadStoryboard,
} from '@dockflow/plugin-cad/functions/cad-types';
import { generateCamToolpaths } from '@dockflow/plugin-cad/functions/cam';
import { camSetupSheet, simulateCamToolpaths } from '@dockflow/plugin-cad/functions/cam-post';
import { drawingToPdf } from '@dockflow/plugin-cad/functions/drawing-export';
import { generateDrawing } from '@dockflow/plugin-cad/functions/drawings';
import { normalizeGenerativeStudy } from '@dockflow/plugin-cad/functions/generative';
import { applyCadHistory } from '@dockflow/plugin-cad/functions/history';
import { resolveHolePlan, resolveThread } from '@dockflow/plugin-cad/functions/hole-thread';
import { defaultRenderScene } from '@dockflow/plugin-cad/functions/render';
import { resolveDesignParameters } from '@dockflow/plugin-cad/functions/resolve-design-parameters';
import { solveSimulation, studyMaterial } from '@dockflow/plugin-cad/functions/simulation';
import { solveSketch } from '@dockflow/plugin-cad/functions/solve-sketch';
import { TRPCError } from '@trpc/server';
import { assemblyRequest } from '../assembly-request';
import { cadKernelInstalled, callCadKernel, kernelUnavailableResult } from '../cad-kernel';
import type { cadDesigns } from '../db/schema';
import { hasAssembly } from '../has-assembly';

/**
 * CAD editor (Fusion parity, .agents/requirements/fusion360-editor.md): design
 * documents persist per account; all geometry runs in the OCCT kernel
 * worker. Every procedure is auto-exposed as an MCP tool
 * (dockflow_cad_*), so agents get exactly the human's control.
 */

export const MAX_STEP_BASE64 = 96 * 1024 * 1024;

export function toClient(row: typeof cadDesigns.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as CadDesign,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function kernel<T>(request: Record<string, unknown>): Promise<T> {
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

export async function recomputeDesign(
  userId: string,
  document: CadDesign,
  prepared: PreparedDesign,
): Promise<CadRecomputeResult> {
  if (!cadKernelInstalled()) return kernelUnavailableResult();
  if (hasAssembly(document)) {
    const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
    return kernel<CadRecomputeResult>({ op: 'assembly', instances });
  }
  return kernel<CadRecomputeResult>({ op: 'recompute', design: prepared.document });
}

/**
 * Solve every constrained sketch before the kernel sees it, so driving
 * dimensions drive the solid. A conflicting sketch is a named error
 * listing the offending constraints; redundant constraints solve fine.
 */
export interface PreparedDesign {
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
export function prepareDesignWithReport(document: CadDesign): PreparedDesign {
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
      // Name the first offending ids plus the total: a panel-grown
      // sketch can conflict on thousands of inferred constraints, and
      // joining them all makes a multi-KB error the panel then renders.
      const nameIds = (ids: string[]) =>
        ids.length > 20
          ? `${ids.slice(0, 20).join(', ')}, … (${ids.length} total)`
          : ids.join(', ');
      if (!result.solved) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            result.conflictingConstraintIds.length > 0
              ? `Sketch ${feature.name} has conflicting constraints: ${nameIds(result.conflictingConstraintIds)}`
              : `Sketch ${feature.name} could not be solved (status ${result.status}, residual ${result.residualNorm})`,
        });
      }
      if (result.redundantConstraintIds.length > 0) {
        warningFeatureIds.push({
          featureId: feature.id,
          message: `redundant constraints: ${nameIds(result.redundantConstraintIds)}`,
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

export function prepareDesign(document: CadDesign): CadDesign {
  return prepareDesignWithReport(document).document;
}

/** Merge history warnings / rolled-back / warning states into a result. */
export function withHistoryStates(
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
export async function simulationMesh(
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

export async function runStudy(userId: string, document: CadDesign, study: CadSimulationStudy) {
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

export function findStudy(document: CadDesign, studyId: string): CadSimulationStudy {
  const study = (document.simulationStudies ?? []).find((entry) => entry.id === studyId);
  if (!study) throw new TRPCError({ code: 'NOT_FOUND', message: `unknown study ${studyId}` });
  return study;
}

/** Generative design jobs (§12): in-memory, per-account, cancellable. */
export interface GenerativeJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'failed';
  done: number;
  total: number;
  outcomes: CadGenerativeOutcome[];
  error?: string | undefined;
  cancelRequested: boolean;
}
export const generativeJobs = new Map<string, GenerativeJob>();
let generativeJobCounter = 0;
/** Job id counters live in shared; parts bump via these (import bindings are read-only). */
export const nextGenerativeJobId = () => `gen-job-${++generativeJobCounter}`;

export function findGenerativeStudy(document: CadDesign, studyId: string): CadGenerativeStudy {
  const study = (document.generativeStudies ?? []).find((entry) => entry.id === studyId);
  if (!study)
    throw new TRPCError({ code: 'NOT_FOUND', message: `unknown generative study ${studyId}` });
  return study;
}

export async function generativeMesh(userId: string, document: CadDesign) {
  return simulationMesh(userId, document, {
    id: 'generative',
    name: 'generative',
    type: 'static',
  });
}

export function generativeCombos(study: CadGenerativeStudy) {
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
export async function camModelBounds(
  userId: string,
  document: CadDesign,
): Promise<CadCamBounds | null> {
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
  } catch (error) {
    ignoreCaughtError(
      'cam model bounds in shared',
      error,
      'bounds are optional metadata for the caller',
    );
    return null;
  }
}

export function findCamSetup(document: CadDesign, setupId: string): CadCamSetup {
  const setup = (document.camSetups ?? []).find((entry) => entry.id === setupId);
  if (!setup) throw new TRPCError({ code: 'NOT_FOUND', message: `unknown CAM setup ${setupId}` });
  return setup;
}

export async function runCamGenerate(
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
export interface CamJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'failed';
  done: number;
  total: number;
  result: CadCamResult | null;
  error?: string | undefined;
  cancelRequested: boolean;
}
export const camJobs = new Map<string, CamJob>();
let camJobCounter = 0;
export const nextCamJobId = () => `cam-job-${++camJobCounter}`;

export function findDrawing(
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
export async function recomputeForDrawing(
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
export async function drawingPdfForExport(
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
export async function simulationReportPdf(userId: string, document: CadDesign, studyId: string) {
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
export async function camSetupSheetForExport(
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

export function findRenderScene(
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

export function findStoryboard(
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
export function ensureRenderMesh(result: CadRecomputeResult): CadRecomputeResult {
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
  const faces: Array<[number, number, number, number]> = [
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
