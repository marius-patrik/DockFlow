/** cad router procedures, part 3 of 4 — merged by ../cad.ts. */

import {
  CAD_COLOUR_MAPS,
  CAD_KEYBOARD_HELP,
  CAD_STATE_DESCRIPTORS,
  CAD_TERMINOLOGY,
  DEFAULT_CAD_ACCESSIBILITY,
  HIGH_CONTRAST_VIEWPORT,
} from '@dockflow/client/lib/cad/accessibility';
import { accessibleCadTree } from '@dockflow/client/lib/cad/accessible-cad-tree';
import { batchPlan } from '@dockflow/client/lib/cad/batch-plan';
import { cadAnnouncement } from '@dockflow/client/lib/cad/cad-announcement';
import { cadBindingConflicts } from '@dockflow/client/lib/cad/cad-binding-conflicts';
import { captureJointAction } from '@dockflow/client/lib/cad/capture-joint-action';
import { coolingStudy } from '@dockflow/client/lib/cad/cooling-study';
import {
  CAD_COMMANDS,
  CAD_SCRIPT_HELP,
  CAD_WORKSPACES,
  MOUSE_PRESETS,
} from '@dockflow/client/lib/cad/customisation';
import { defaultCustomisation } from '@dockflow/client/lib/cad/default-customisation';
import { defaultRenderScene } from '@dockflow/client/lib/cad/default-render-scene';
import { drawingSheetToSvg } from '@dockflow/client/lib/cad/drawing-sheet-to-svg';
import { drawingToDxf } from '@dockflow/client/lib/cad/drawing-to-dxf';
import { drawingToPdf } from '@dockflow/client/lib/cad/drawing-to-pdf';
import {
  generateDrawing,
  renumberBalloons,
  verifyPrintScale,
} from '@dockflow/client/lib/cad/drawings';
import { ecadExchange } from '@dockflow/client/lib/cad/ecad-exchange';
import { ELECTRONICS_SCOPE } from '@dockflow/client/lib/cad/electronics';
import { enclosureFit } from '@dockflow/client/lib/cad/enclosure-fit';
import { explodeOffsets } from '@dockflow/client/lib/cad/explode-offsets';
import { findElectronicsLink } from '@dockflow/client/lib/cad/find-electronics-link';
import { focalLengthToFovDeg } from '@dockflow/client/lib/cad/focal-length-to-fov-deg';
import { linkFromBoard } from '@dockflow/client/lib/cad/link-from-board';
import { macroToScript } from '@dockflow/client/lib/cad/macro-to-script';
import { nestFlatPattern } from '@dockflow/client/lib/cad/nest-flat-pattern';
import { normalizeCadAccessibility } from '@dockflow/client/lib/cad/normalize-cad-accessibility';
import { normalizeCadLocale } from '@dockflow/client/lib/cad/normalize-cad-locale';
import { normalizeCustomisation } from '@dockflow/client/lib/cad/normalize-customisation';
import { normalizeElectronicsLink } from '@dockflow/client/lib/cad/normalize-electronics-link';
import { outlineFromBodyFace } from '@dockflow/client/lib/cad/outline-from-body-face';
import { outlineFromSketch } from '@dockflow/client/lib/cad/outline-from-sketch';
import { parseAddInManifest } from '@dockflow/client/lib/cad/parse-add-in-manifest';
import { pullOutlineToBoard } from '@dockflow/client/lib/cad/pull-outline-to-board';
import { RENDER_ENVIRONMENTS, RENDER_RESOLUTION_PRESETS } from '@dockflow/client/lib/cad/render';
import { runCadScript } from '@dockflow/client/lib/cad/run-cad-script';
import { sampleStoryboard } from '@dockflow/client/lib/cad/sample-storyboard';
import { SHEET_METAL_RULE_LIBRARY } from '@dockflow/client/lib/cad/sheet-metal';
import { sheetMetalFlatPattern } from '@dockflow/client/lib/cad/sheet-metal-flat-pattern';
import type {
  CadDesign,
  CadDrawing,
  CadRenderScene,
  CadStoryboard,
} from '@dockflow/client/lib/cad-types';
import { parseBoard } from '@dockflow/client/lib/kicad/board';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  accessibilityInput,
  customisationInput,
  designInput,
  drawingInput,
  electronicsLinkInput,
  num,
  renderSceneInput,
  storyboardInput,
} from '../cad-input';
import { cadRenderJobs } from '../cad-render';
import { instanceCentres } from '../instance-centres';
import { protectedProcedure } from '../procedure';
import { publishStoryboard } from '../publish-storyboard';
import { renderDesignPng } from '../render-design-png';
import { renderTurntable } from '../render-turntable';
import { runRenderQueue } from '../run-render-queue';
import { storyboardRenderOptions } from '../storyboard-render-options';
import { camModelBounds } from './cam-model-bounds';
import { ensureRenderMesh } from './ensure-render-mesh';
import { findDrawing } from './find-drawing';
import { findRenderScene } from './find-render-scene';
import { findStoryboard } from './find-storyboard';
import { prepareDesign } from './prepare-design';
import { recomputeForDrawing } from './recompute-for-drawing';

export const cadProceduresPart03 = {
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
      fireAndForget(
        'run render queue in cad',
        runRenderQueue(job, document, ensureRenderMesh(result), scenes),
      );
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

  /**
   * Cut across bend (§7): a cut drawn in the flat state propagates
   * to the folded sheet — boundary subdivided at tangent lines and
   * bend arc steps, mapped onto the neutral surface with normals,
   * crossed bends named, distortion risks warned. Auto-MCP
   * (dockflow_cad_sheetMetalCutAcrossBend). Viewport cut-tool
   * wiring remains panel work.
   */
  sheetMetalCutAcrossBend: protectedProcedure
    .input(
      z.object({
        elements: z
          .array(
            z.discriminatedUnion('kind', [
              z.object({ kind: z.literal('leg'), length: num.positive().max(1e6) }),
              z.object({
                kind: z.literal('bend'),
                angleDeg: num.positive().max(180),
                bendRadius: num.positive().max(1e6),
                thickness: num.positive().max(1e6),
                kFactor: num.min(0).max(1),
                direction: z.enum(['up', 'down']),
              }),
            ]),
          )
          .min(1)
          .max(256),
        polygon: z
          .array(z.tuple([num, num]))
          .min(3)
          .max(4096),
        axisLength: num.positive().max(1e6).optional(),
        maxArcStepDeg: num.positive().max(90).optional(),
      }),
    )
    .query(({ input }) => {
      try {
        return cutAcrossBend(input);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'cut across bend failed',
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
};
