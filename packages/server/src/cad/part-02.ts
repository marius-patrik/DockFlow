/** cad router procedures, part 2 of 4 — merged by ../cad.ts. */

import {
  CAM_CUTTING_PRESETS,
  CAM_MACHINES,
  CAM_TOOL_LIBRARY,
  camSetupStale,
  camToolsForDesign,
  exportCamTools,
  generateCamToolpaths,
  importCamTools,
} from '@dockflow/client/lib/cad/cam';
import {
  ADDITIVE_MACHINES,
  additiveBuild,
  CUTTING_PROCESSES,
  cuttingToolpath,
  inspectionDeviation,
  nestParts,
  stockVerification,
} from '@dockflow/client/lib/cad/cam-additive';
import { drawingSheetToSvg } from '@dockflow/client/lib/cad/drawing-sheet-to-svg';
import {
  DRAWING_GDT_SYMBOLS,
  DRAWING_SHEET_PRESETS,
  generateDrawing,
} from '@dockflow/client/lib/cad/drawings';
import { filterOutcomes } from '@dockflow/client/lib/cad/filter-outcomes';
import { normalizeGenerativeStudy } from '@dockflow/client/lib/cad/normalize-generative-study';
import { outcomeScatter } from '@dockflow/client/lib/cad/outcome-scatter';
import { outcomeToFeatures } from '@dockflow/client/lib/cad/outcome-to-features';
import { postProcessCam } from '@dockflow/client/lib/cad/post-process-cam';
import { probeWorkOffsetUpdate } from '@dockflow/client/lib/cad/probe-work-offset-update';
import { simulateCamToolpaths } from '@dockflow/client/lib/cad/simulate-cam-toolpaths';
import { solveGenerative } from '@dockflow/client/lib/cad/solve-generative';
import type {
  CadCamSetup,
  CadDesign,
  CadDrawing,
  CadGenerativeStudy,
} from '@dockflow/client/lib/cad-types';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  camGeometryInput,
  camSetupInput,
  camSurfaceInput,
  designInput,
  drawingInput,
  generativeStudyInput,
  num,
} from '../cad-input';
import { protectedProcedure } from '../procedure';
import { camModelBounds } from './cam-model-bounds';
import { camSetupSheetForExport } from './cam-setup-sheet-for-export';
import { findCamSetup } from './find-cam-setup';
import { findDrawing } from './find-drawing';
import { findGenerativeStudy } from './find-generative-study';
import { generativeCombos } from './generative-combos';
import { generativeMesh } from './generative-mesh';
import { nextCamJobId } from './next-cam-job-id';
import { nextGenerativeJobId } from './next-generative-job-id';
import { recomputeForDrawing } from './recompute-for-drawing';
import { runCamGenerate } from './run-cam-generate';
import { type CamJob, camJobs, type GenerativeJob, generativeJobs } from './shared';

export const cadProceduresPart02 = {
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
        id: nextGenerativeJobId(),
        userId: ctx.session.user.id,
        status: 'running',
        done: 0,
        total: combos.length,
        outcomes: [],
        cancelRequested: false,
      };
      generativeJobs.set(job.id, job);
      fireAndForget(
        'generative start in cad',
        (async () => {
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
        })(),
      );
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
        id: nextCamJobId(),
        userId: ctx.session.user.id,
        status: 'running',
        done: 0,
        total: Math.max(active.length, 1),
        result: null,
        cancelRequested: false,
      };
      camJobs.set(job.id, job);
      fireAndForget(
        'cam start in cad',
        (async () => {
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
        })(),
      );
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
};
