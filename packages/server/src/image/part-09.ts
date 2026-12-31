import {
  normalizeAutomationState,
  validatePluginManifest,
} from '@dockflow/plugin-image/functions/image-automation';
import { searchFilters } from '@dockflow/plugin-image/functions/image-filter-catalogue';
import {
  clipboardProfileDecision,
  ILLUSTRATOR_PASTE_OPTIONS,
  importSummary,
  scannerStatus,
  searchImportSources,
} from '@dockflow/plugin-image/functions/image-import';
import {
  alignRects,
  brushDynamics,
  combineSelectionMask,
  cropRectForRatio,
  DIALOG_CATALOGUE,
  diffToolOptions,
  distributeRects,
  imageSizeEstimate,
  PRESET_TYPES,
  presetManagerOp,
  resetToolOptions,
  resolutionPlan,
  searchDialogs,
  sliceRect,
  smoothStrokePoints,
  straightenAngle,
  symmetryPoints,
  zoomScale,
} from '@dockflow/plugin-image/functions/image-options';
import {
  BUILTIN_PRESET_SETS,
  exportPresetFile,
  importPresetFile,
  PRESET_CONTENT_TYPES,
  type PresetContentOp,
  type PresetContentType,
  presetApplyPlan,
  presetCatalogueSummary,
  presetContentOp,
  presetThumbnail,
  SAMPLE_IMAGES,
  searchPresets,
  TUTORIALS,
} from '@dockflow/plugin-image/functions/image-presets';
import {
  pluginLifecycle,
  SCRIPT_API_AREAS,
  scriptApiSummary,
  searchScriptApi,
} from '@dockflow/plugin-image/functions/image-scripting';
import {
  searchTools,
  toolInventorySummary,
  verifyTool,
  verifyToolInventory,
} from '@dockflow/plugin-image/functions/image-tools';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { filterCatalogueSummary, verifyFilter, verifyFilters } from '../image-filter-verification';
import { loadColourPolicy } from '../image-icc';
import {
  importProbe,
  loadFilesIntoStack,
  pasteClipboard,
  placeIntoDocument,
  replacePlacedContents,
  verifyImportWorkflows,
} from '../image-import';
import {
  loadAdjustmentDefaults,
  loadPresetLibrary,
  loadToolOptions,
  saveAdjustmentDefaults,
  savePresetLibrary,
  saveToolOptions,
} from '../image-options';
import { loadPresetContent, savePresetContent } from '../image-presets';
import {
  rawHistogram,
  rawPanelCatalogue,
  verifyRawPanel,
  verifyRawPanels,
} from '../image-raw-verification';
import { scriptApiProbe, verifyScriptApi } from '../image-scripting';
import { verificationCatalogue } from '../image-verification';
import { protectedProcedure } from '../procedure';
import { b64, layerInput, layerOf, load, mutate, store } from './shared';

export const imageProceduresPart09 = {
  adjustmentDefaults: protectedProcedure.query(async ({ ctx }) => ({
    defaults: await loadAdjustmentDefaults(ctx.session.user.id),
  })),
  saveAdjustmentDefaults: protectedProcedure
    .input(
      z.object({
        defaults: z.record(z.string().max(40), z.record(z.string().max(40), z.unknown())),
      }),
    )
    .mutation(async ({ ctx, input }) => ({
      defaults: await saveAdjustmentDefaults(ctx.session.user.id, input.defaults),
    })),
  toolOptionsState: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadToolOptions(ctx.session.user.id);
    return { state, changed: diffToolOptions(state) };
  }),
  saveToolOptions: protectedProcedure
    .input(z.object({ state: z.record(z.string(), z.record(z.string(), z.unknown())) }))
    .mutation(async ({ ctx, input }) => saveToolOptions(ctx.session.user.id, input.state)),
  resetToolOptions: protectedProcedure
    .input(z.object({ tool: z.string().max(64).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const current = await loadToolOptions(ctx.session.user.id);
      return saveToolOptions(ctx.session.user.id, resetToolOptions(current, input?.tool));
    }),
  toolBehaviour: protectedProcedure
    .input(
      z.object({
        canvas: z.object({ width: z.number().min(1), height: z.number().min(1) }),
        cropPreset: z.string().max(32).optional(),
        selectionOperation: z.enum(['new', 'add', 'subtract', 'intersect']).optional(),
        currentMask: z.array(z.number()).max(1_000_000).optional(),
        nextMask: z.array(z.number()).max(1_000_000).optional(),
        straightenFrom: z.object({ x: z.number(), y: z.number() }).optional(),
        straightenTo: z.object({ x: z.number(), y: z.number() }).optional(),
        brush: z.record(z.string(), z.unknown()).optional(),
        pressure: z.number().min(0).max(1).optional(),
        strokePoints: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .max(10000)
          .optional(),
        smoothing: z.number().min(0).max(100).optional(),
        symmetry: z.string().max(16).optional(),
        rects: z
          .array(
            z.object({
              x: z.number(),
              y: z.number(),
              width: z.number(),
              height: z.number(),
            }),
          )
          .max(1000)
          .optional(),
        align: z.string().max(16).optional(),
        distribute: z.string().max(16).optional(),
        zoomMode: z.string().max(16).optional(),
        viewport: z.object({ width: z.number().min(1), height: z.number().min(1) }).optional(),
        resolutionPpi: z.number().min(1).max(2400).optional(),
        sliceStart: z.object({ x: z.number(), y: z.number() }).optional(),
        sliceOptions: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .query(({ input }) => ({
      cropRect: input.cropPreset ? cropRectForRatio(input.canvas, input.cropPreset) : undefined,
      selectionMask:
        input.currentMask && input.nextMask
          ? Array.from(
              combineSelectionMask(
                input.currentMask,
                input.nextMask,
                input.selectionOperation ?? 'new',
              ),
            )
          : undefined,
      straightenAngle:
        input.straightenFrom && input.straightenTo
          ? straightenAngle(input.straightenFrom, input.straightenTo)
          : undefined,
      brush: input.brush
        ? brushDynamics(
            input.brush as Record<string, boolean | number | string>,
            input.pressure ?? 1,
          )
        : undefined,
      smoothedStroke: input.strokePoints
        ? smoothStrokePoints(input.strokePoints, input.smoothing ?? 0)
        : undefined,
      symmetryPoints:
        input.symmetry && input.strokePoints?.[0]
          ? symmetryPoints(input.strokePoints[0], input.canvas, input.symmetry)
          : undefined,
      aligned: input.rects && input.align ? alignRects(input.rects, input.align) : undefined,
      distributed:
        input.rects && input.distribute
          ? distributeRects(input.rects, input.distribute)
          : undefined,
      zoomScale:
        input.zoomMode && input.viewport
          ? zoomScale(input.zoomMode, input.canvas, input.viewport, input.resolutionPpi)
          : undefined,
      sliceRect:
        input.sliceStart && input.sliceOptions
          ? sliceRect(
              input.sliceStart,
              input.sliceOptions as Record<string, boolean | number | string>,
              input.canvas,
            )
          : undefined,
    })),
  dialogCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      dialogs: searchDialogs(input?.query ?? ''),
      total: DIALOG_CATALOGUE.length,
      available: DIALOG_CATALOGUE.filter((d) => d.available).length,
    })),
  imageSizeEstimate: protectedProcedure
    .input(
      z.object({
        width: z.number().min(1).max(300000),
        height: z.number().min(1).max(300000),
        channels: z.number().int().min(1).max(64).optional(),
        bitDepth: z.number().int().min(1).max(32).optional(),
        layers: z.number().int().min(1).max(8000).optional(),
      }),
    )
    .query(({ input }) => imageSizeEstimate(input)),
  presetLibrary: protectedProcedure.query(async ({ ctx }) => ({
    library: await loadPresetLibrary(ctx.session.user.id),
    types: [...PRESET_TYPES],
  })),
  presetManager: protectedProcedure
    .input(
      z.object({
        type: z.enum(PRESET_TYPES),
        action: z.enum(['load', 'append', 'replace', 'reset', 'rename', 'delete']),
        items: z
          .array(
            z.object({
              name: z.string().max(200),
              data: z.record(z.string(), z.unknown()).optional(),
            }),
          )
          .max(1000)
          .optional(),
        name: z.string().max(200).optional(),
        newName: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const library = await loadPresetLibrary(ctx.session.user.id);
      try {
        const next = presetManagerOp(library, input);
        return { library: await savePresetLibrary(ctx.session.user.id, next) };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  resolutionPlan: protectedProcedure
    .input(
      z.object({
        missing: z
          .array(
            z.object({
              kind: z.enum(['font', 'link', 'profile']),
              name: z.string().max(500),
              suggestion: z.string().max(500).optional(),
            }),
          )
          .max(1000),
        policy: z.record(z.string(), z.string().max(500)).optional(),
        overrides: z.record(z.string(), z.string().max(500)).optional(),
      }),
    )
    .query(({ input }) =>
      resolutionPlan(
        input.missing,
        input.policy as Partial<Record<'font' | 'link' | 'profile', string>> | undefined,
        input.overrides,
      ),
    ),

  // --- Slice 17: presets & content libraries (§32) ---
  presetCatalogue: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(200).optional(),
          type: z.enum(PRESET_CONTENT_TYPES).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const state = await loadPresetContent(ctx.session.user.id);
      return {
        summary: presetCatalogueSummary(),
        sets: BUILTIN_PRESET_SETS.filter((s) => !input?.type || s.type === input.type).map((s) => ({
          id: s.id,
          type: s.type,
          name: s.name,
          description: s.description,
          count: s.items.length,
        })),
        matches: searchPresets(input?.query ?? '', {
          type: input?.type,
          userItems: state.items,
        }).map((hit) => ({ ...hit, thumbnail: presetThumbnail(hit, state.thumbnailSize) })),
      };
    }),
  presetContentState: protectedProcedure.query(async ({ ctx }) => ({
    state: await loadPresetContent(ctx.session.user.id),
  })),
  presetContentOp: protectedProcedure
    .input(
      z.object({
        action: z.enum([
          'add',
          'rename',
          'delete',
          'duplicate',
          'create-group',
          'rename-group',
          'delete-group',
          'move',
          'load-set',
          'reset-type',
          'set-thumbnail-size',
        ]),
        type: z.enum(PRESET_CONTENT_TYPES).optional(),
        id: z.string().max(300).optional(),
        name: z.string().max(200).optional(),
        newName: z.string().max(200).optional(),
        group: z.string().max(200).optional(),
        index: z.number().int().min(0).max(10000).optional(),
        setId: z.string().max(300).optional(),
        mode: z.enum(['append', 'replace']).optional(),
        size: z.enum(['small', 'medium', 'large', 'list']).optional(),
        tags: z.array(z.string().max(64)).max(20).optional(),
        data: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadPresetContent(ctx.session.user.id);
      const op = (
        input.action === 'add'
          ? {
              action: 'add',
              item: {
                type: input.type as PresetContentType,
                name: input.name ?? 'Untitled preset',
                group: input.group ?? 'Ungrouped',
                tags: input.tags ?? [],
                data: input.data ?? {},
              },
            }
          : input
      ) as PresetContentOp;
      try {
        return { state: await savePresetContent(ctx.session.user.id, presetContentOp(state, op)) };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  exportPresetFile: protectedProcedure
    .input(z.object({ type: z.enum(PRESET_CONTENT_TYPES).optional() }).optional())
    .query(async ({ ctx, input }) =>
      exportPresetFile(await loadPresetContent(ctx.session.user.id), input?.type),
    ),
  importPresetFile: protectedProcedure
    .input(
      z.object({
        content: z.string().max(5_000_000),
        mode: z.enum(['append', 'replace']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const result = importPresetFile(
          await loadPresetContent(ctx.session.user.id),
          input.content,
          input.mode ?? 'append',
        );
        return {
          state: await savePresetContent(ctx.session.user.id, result.state),
          added: result.added,
          renamed: result.renamed,
        };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  presetApplyPlan: protectedProcedure
    .input(z.object({ id: z.string().max(300) }))
    .query(async ({ ctx, input }) => {
      const state = await loadPresetContent(ctx.session.user.id);
      const hit = searchPresets('', { userItems: state.items, limit: 5000 }).find(
        (i) => i.id === input.id,
      );
      if (!hit) throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown preset ${input.id}` });
      return presetApplyPlan(hit);
    }),
  sampleContent: protectedProcedure.query(() => ({
    samples: SAMPLE_IMAGES,
    tutorials: TUTORIALS,
  })),
  // --- Slice 18: tool inventory verification (§33) ---
  toolInventory: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      summary: toolInventorySummary(),
      tools: searchTools(input?.query ?? ''),
    })),
  verifyTools: protectedProcedure.query(() => verifyToolInventory()),
  toolProbe: protectedProcedure.input(z.object({ id: z.string().max(100) })).query(({ input }) => {
    try {
      return verifyTool(input.id);
    } catch (e) {
      throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
    }
  }),
  // --- Slice 19: verification matrices (§34) ---
  verificationCatalogue: protectedProcedure.query(() => verificationCatalogue()),
  // --- Slice 20: filter-by-filter verification (§35) ---
  filterCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      summary: filterCatalogueSummary(),
      filters: searchFilters(input?.query ?? ''),
    })),
  verifyFilters: protectedProcedure
    .input(z.object({ group: z.string().max(60).optional() }).optional())
    .query(({ input }) => verifyFilters(input?.group)),
  filterProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return verifyFilter(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  // --- Slice 21: Camera Raw panel-by-panel verification (§36) ---
  rawPanelCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => rawPanelCatalogue(input?.query)),
  verifyRawPanels: protectedProcedure.query(() => verifyRawPanels()),
  rawPanelProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return verifyRawPanel(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  rawHistogram: protectedProcedure.input(layerInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const layer = layerOf(doc, input.layerId);
    const sharp = (await import('sharp')).default;
    const { data } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return rawHistogram(data);
  }),
  // --- Slice 22: scripting / plugin API surface (§37) ---
  scriptApiCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => {
      const areas = input?.query ? searchScriptApi(input.query) : SCRIPT_API_AREAS;
      return { areas, summary: scriptApiSummary() };
    }),
  verifyScriptApi: protectedProcedure.query(() => verifyScriptApi()),
  scriptApiProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await scriptApiProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  pluginLifecycle: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        op: z.enum(['install', 'update', 'remove', 'enable', 'disable']),
        manifest: z.unknown().optional(),
        pluginId: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let log: string[] = [];
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const state = normalizeAutomationState(d.automation);
          let action: Parameters<typeof pluginLifecycle>[1];
          if (input.op === 'install' || input.op === 'update') {
            const { plugin, errors } = validatePluginManifest(input.manifest);
            if (!plugin) throw new TRPCError({ code: 'BAD_REQUEST', message: errors.join('; ') });
            action = { op: input.op, plugin };
          } else {
            if (!input.pluginId)
              throw new TRPCError({ code: 'BAD_REQUEST', message: 'pluginId is required' });
            action = { op: input.op, pluginId: input.pluginId };
          }
          try {
            const result = pluginLifecycle(state.plugins, action);
            log = result.log;
            d.automation = { ...state, plugins: result.plugins };
          } catch (e) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
          }
          return d;
        },
        `Plugin ${input.op}`,
      );
      return { doc, log, plugins: normalizeAutomationState(doc.automation).plugins };
    }),
  // --- Slice 23: import workflows (§38) ---
  importCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      sources: searchImportSources(input?.query ?? ''),
      summary: importSummary(),
      illustratorPasteOptions: ILLUSTRATOR_PASTE_OPTIONS,
      scanner: scannerStatus(),
    })),
  verifyImport: protectedProcedure.query(() => verifyImportWorkflows()),
  importProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await importProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  placeImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        dataBase64: b64,
        linked: z.boolean().optional(),
        sourceRef: z.string().max(1000).optional(),
        transform: z
          .object({
            scalePercent: z.number().min(0.1).max(6400).optional(),
            width: z.number().min(1).max(65536).optional(),
            height: z.number().min(1).max(65536).optional(),
            rotation: z.number().min(-3600).max(3600).optional(),
            anchor: z
              .enum([
                'top-left',
                'top',
                'top-right',
                'left',
                'centre',
                'right',
                'bottom-left',
                'bottom',
                'bottom-right',
              ])
              .optional(),
            x: z.number().min(-65536).max(65536).optional(),
            y: z.number().min(-65536).max(65536).optional(),
            fit: z.boolean().optional(),
          })
          .optional(),
        rasterise: z
          .object({
            page: z.number().int().min(1).max(10000).optional(),
            dpi: z.number().min(9).max(2400).optional(),
            antiAlias: z.boolean().optional(),
            cropBox: z.enum(['media', 'crop', 'trim', 'bleed', 'art']).optional(),
          })
          .optional(),
        profileAction: z.enum(['use-embedded', 'convert', 'assign', 'discard']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await placeIntoDocument(doc, {
              name: input.name,
              buffer: Buffer.from(input.dataBase64, 'base64'),
              linked: input.linked,
              sourceRef: input.sourceRef,
              transform: input.transform,
              rasterise: input.rasterise,
              profile: {
                action: input.profileAction,
                policy: await loadColourPolicy(ctx.session.user.id),
              },
            });
            return doc;
          },
          input.linked ? 'Place Linked' : 'Place Embedded',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  replacePlacedContents: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        name: z.string().min(1).max(200),
        dataBase64: b64,
        profileAction: z.enum(['use-embedded', 'convert', 'assign', 'discard']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await replacePlacedContents(
              doc,
              input.layerId,
              input.name,
              Buffer.from(input.dataBase64, 'base64'),
              {},
              {
                action: input.profileAction,
                policy: await loadColourPolicy(ctx.session.user.id),
              },
            );
            return doc;
          },
          'Replace Contents',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  loadIntoStack: protectedProcedure
    .input(
      z.object({
        files: z
          .array(z.object({ name: z.string().min(1).max(200), dataBase64: b64 }))
          .min(1)
          .max(100),
        sortByName: z.boolean().optional(),
        smart: z.boolean().optional(),
        profileAction: z.enum(['use-embedded', 'convert', 'assign', 'discard']).optional(),
        workingSpace: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const doc = await loadFilesIntoStack(
          input.files.map((f) => ({
            name: f.name,
            buffer: Buffer.from(f.dataBase64, 'base64'),
          })),
          {
            sortByName: input.sortByName,
            smart: input.smart,
            profile: {
              action: input.profileAction,
              workingSpaceId: input.workingSpace,
              policy: await loadColourPolicy(ctx.session.user.id),
            },
          },
        );
        return store(ctx.session.user.id, doc);
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  pasteClipboardImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        dataBase64: b64,
        policy: z.enum(['ask', 'assume-working', 'convert', 'discard']).optional(),
        embeddedProfile: z.string().max(200).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await load(ctx.session.user.id, input.id);
      const decision = clipboardProfileDecision(
        input.policy ?? 'ask',
        input.embeddedProfile ?? null,
        String(existing.profile ?? 'sRGB'),
      );
      if (decision.action === 'needs-dialog') return { decision, doc: existing };
      try {
        let result: Awaited<ReturnType<typeof pasteClipboard>> | undefined;
        const doc = await mutate(
          ctx.session.user.id,
          input.id,
          async (d) => {
            result = await pasteClipboard(
              d,
              Buffer.from(input.dataBase64, 'base64'),
              input.policy ?? 'ask',
              input.embeddedProfile ?? null,
            );
            return d;
          },
          'Paste',
        );
        return { decision: result?.decision ?? decision, doc };
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
};
