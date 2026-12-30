import { clampHistoryOptions } from '@dockflow/plugin-image/functions/image-analysis';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  AI_MODELS,
  aiGenerativeExpand,
  aiGenerativeFill,
  aiPngOf,
  aiRawOf,
  aiRemoveBackground,
  aiSelect,
  aiSkyReplace,
  aiUpscale,
  embedCredentials,
  extractCredentials,
  NEURAL_FILTERS,
  neuralFilterRaw,
  provenanceManifest,
  recordProvenance,
  verifyProvenance,
} from '../image-ai';
import { generateImageWithProvider, imageAiProviderStatus } from '../image-ai-provider';
import { exportPng, newId } from '../image-core';
import {
  focusStackLayers,
  importRawImage,
  mergeHdrLayers,
  photomergeLayers,
  stackStatisticsLayers,
} from '../image-merge';
import { developLayer, type RawMask, type RawSettings } from '../image-raw';
import {
  BUILTIN_RAW_PRESETS,
  clippingStats,
  parseXmpSettings,
  settingsToXmp,
} from '../image-raw-presets';
import { selectionToPath } from '../image-type-shape';
import { protectedProcedure } from '../procedure';
import {
  b64,
  type HistoryState,
  historyOptionsOf,
  idInput,
  layerInput,
  layerOf,
  load,
  loadHistory,
  mutate,
  rawMaskInput,
  rawNum,
  rawSettingsInput,
  requireAccess,
  store,
  storeHistory,
} from './shared';

export const imageProceduresPart03 = {
  pathToSelection: protectedProcedure
    .input(z.object({ id: z.string(), pathId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const path = doc.paths?.find((p) => p.id === input.pathId);
        if (!path) throw new TRPCError({ code: 'NOT_FOUND', message: 'Path not found' });
        const xs = path.points.map((p) => p.x);
        const ys = path.points.map((p) => p.y);
        doc.selection = {
          kind: 'polygon',
          x: Math.min(...xs),
          y: Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
          points: path.points.map((p) => ({ x: p.x, y: p.y })),
        };
        return doc;
      }),
    ),
  selectionToPath: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().max(100).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const path = selectionToPath(doc);
        if (!path) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No selection' });
        if (input.name) path.name = input.name;
        doc.paths = [...(doc.paths ?? []), path];
        return doc;
      }),
    ),

  rawDevelop: protectedProcedure
    .input(
      layerInput.extend({
        settings: rawSettingsInput,
        masks: z.array(rawMaskInput).max(32).default([]),
        asNewLayer: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        const developed = await developLayer(
          doc,
          layer,
          input.settings as RawSettings,
          input.masks as RawMask[],
        );
        if (input.asNewLayer)
          doc.layers.push({
            ...developed,
            id: crypto.randomUUID(),
            name: `${layer.name} (Camera Raw)`,
          });
        else Object.assign(layer, developed);
        return doc;
      }),
    ),
  rawReset: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      const layer = layerOf(doc, input.layerId);
      if (layer.rawSourcePngBase64) layer.pngBase64 = layer.rawSourcePngBase64;
      layer.rawSettings = undefined;
      layer.rawMasks = undefined;
      return doc;
    }),
  ),
  rawClipping: protectedProcedure.input(layerInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const layer = layerOf(doc, input.layerId);
    const sharp = (await import('sharp')).default;
    const { data } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return clippingStats(data);
  }),
  rawPresets: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return [...BUILTIN_RAW_PRESETS, ...(doc.rawPresets ?? [])];
  }),
  rawSavePreset: protectedProcedure
    .input(
      z.object({ id: z.string(), name: z.string().min(1).max(100), settings: rawSettingsInput }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.rawPresets = [
          ...(doc.rawPresets ?? []),
          { id: crypto.randomUUID(), name: input.name, settings: input.settings as RawSettings },
        ];
        return doc;
      }),
    ),
  rawSnapshot: protectedProcedure
    .input(layerInput.extend({ name: z.string().min(1).max(100) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        doc.rawSnapshots = [
          ...(doc.rawSnapshots ?? []),
          {
            id: crypto.randomUUID(),
            name: input.name,
            settings: layer.rawSettings ?? {},
            masks: layer.rawMasks ?? [],
          },
        ];
        return doc;
      }),
    ),
  rawApplySnapshot: protectedProcedure
    .input(layerInput.extend({ snapshotId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const snapshot = doc.rawSnapshots?.find((snap) => snap.id === input.snapshotId);
        if (!snapshot) throw new TRPCError({ code: 'NOT_FOUND', message: 'Snapshot not found' });
        const layer = layerOf(doc, input.layerId);
        Object.assign(layer, await developLayer(doc, layer, snapshot.settings, snapshot.masks));
        return doc;
      }),
    ),
  rawExportXmp: protectedProcedure.input(layerInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const layer = layerOf(doc, input.layerId);
    return { xmp: settingsToXmp(layer.rawSettings ?? {}) };
  }),
  rawImportXmp: protectedProcedure
    .input(layerInput.extend({ xmp: z.string().max(1024 * 1024) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        const settings = parseXmpSettings(input.xmp);
        Object.assign(layer, await developLayer(doc, layer, settings, layer.rawMasks ?? []));
        return doc;
      }),
    ),
  importRaw: protectedProcedure
    .input(z.object({ name: z.string().max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) => {
      const { doc, format } = await importRawImage(
        input.name,
        Buffer.from(input.dataBase64, 'base64'),
      );
      await store(ctx.session.user.id, doc);
      return { ...doc, format };
    }),
  mergeHdr: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(2).max(16),
        exposuresEv: z.array(z.number().min(-10).max(10)).max(16).optional(),
        align: z.boolean().default(true),
        alignMaxShift: z.number().int().min(0).max(256).optional(),
        deghost: z.boolean().default(true),
        deghostAmount: z.number().min(0).max(100).optional(),
        deghostRadius: z.number().int().min(0).max(64).optional(),
        deghostReferenceIndex: z.number().int().min(0).max(15).optional(),
        exposure: z.number().min(-5).max(5).optional(),
        gamma: z.number().min(0.2).max(3).optional(),
        detail: rawNum,
        shadow: rawNum,
        highlight: rawNum,
        vibrance: rawNum,
        saturation: rawNum,
        curvePoints: z
          .array(z.object({ x: z.number().min(0).max(255), y: z.number().min(-255).max(510) }))
          .min(2)
          .max(32)
          .optional(),
        completeInAcr: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await mergeHdrLayers(layers, omitUndefined(input));
        doc.bitDepth = 32;
        const layer = {
          id: crypto.randomUUID(),
          name: input.completeInAcr ? 'HDR Merge (Camera Raw)' : 'HDR Merge',
          visible: true,
          opacity: 1,
          blendMode: 'normal' as const,
          pngBase64: merged.pngBase64,
          floatTiffBase64: merged.floatTiffBase64,
          floatMasterBitDepth: 32 as const,
        };
        if (input.completeInAcr) {
          // Complete toning in Camera Raw: the layer develops
          // non-destructively from the float radiance master,
          // seeded with the merge toning settings.
          const acrLayer = {
            ...layer,
            rawSourcePngBase64: merged.pngBase64,
            rawFloatSource: true,
            rawSettings: merged.acrSettings,
            rawMasks: [],
          };
          doc.layers.push(await developLayer(doc, acrLayer, merged.acrSettings, []));
        } else doc.layers.push(layer);
        return doc;
      }),
    ),
  photomerge: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(2).max(16),
        layout: z
          .enum(['auto', 'perspective', 'cylindrical', 'spherical', 'collage', 'reposition'])
          .default('auto'),
        direction: z.enum(['horizontal', 'vertical']).default('horizontal'),
        blend: z.boolean().default(true),
        vignetteRemoval: z.boolean().default(false),
        contentAwareFill: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await photomergeLayers(layers, input);
        for (const layer of doc.layers) layer.visible = false;
        doc.width = merged.width;
        doc.height = merged.height;
        doc.layers.push({
          id: crypto.randomUUID(),
          name: 'Photomerge Panorama',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: merged.pngBase64,
        });
        return doc;
      }),
    ),
  focusStack: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(2).max(32),
        align: z.boolean().default(true),
        seamless: z.boolean().default(true),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await focusStackLayers(layers, input);
        doc.layers.push({
          id: crypto.randomUUID(),
          name: 'Focus Stack',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: merged.pngBase64,
        });
        return doc;
      }),
    ),
  stackStatistics: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerIds: z.array(z.string()).min(1).max(32),
        mode: z.enum([
          'mean',
          'median',
          'minimum',
          'maximum',
          'stddev',
          'range',
          'sum',
          'variance',
          'skewness',
          'kurtosis',
          'entropy',
        ]),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layers = input.layerIds.map((layerId) => layerOf(doc, layerId));
        const merged = await stackStatisticsLayers(layers, input.mode);
        doc.layers.push({
          id: crypto.randomUUID(),
          name: `Stack ${input.mode}`,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: merged.pngBase64,
        });
        return doc;
      }),
    ),

  aiModels: protectedProcedure.query(() => ({
    models: AI_MODELS,
    neuralFilters: NEURAL_FILTERS,
    provider: imageAiProviderStatus(),
  })),
  aiProviderGenerate: protectedProcedure
    .input(z.object({ id: z.string(), prompt: z.string().min(1).max(500) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const generated = await generateImageWithProvider(input.prompt);
        const sharp = (await import('sharp')).default;
        const png = await sharp(generated.png)
          .resize(doc.width, doc.height, { fit: 'cover' })
          .png()
          .toBuffer();
        doc.layers.push({
          id: newId(),
          name: `AI provider: ${input.prompt.slice(0, 40)}`,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: png.toString('base64'),
        });
        recordProvenance(doc, 'provider-generate', generated.model, {
          prompt: input.prompt,
          generated: true,
        });
        return doc;
      }),
    ),
  aiSelect: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        kind: z.enum(['subject', 'sky', 'background', 'people', 'landscape', 'object']),
        point: z.object({ x: z.number(), y: z.number() }).optional(),
        refine: z.number().int().min(0).max(8).default(1),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        await aiSelect(doc, input.kind, input.point, input.refine);
        recordProvenance(doc, `select-${input.kind}`, 'dockflow-segment');
        return doc;
      }),
    ),
  aiRemoveBackground: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      await aiRemoveBackground(doc, layerOf(doc, input.layerId));
      recordProvenance(doc, 'remove-background', 'dockflow-segment');
      return doc;
    }),
  ),
  aiSkyReplace: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        preset: z.enum(['blue', 'sunset', 'storm', 'dawn', 'night']).default('blue'),
        foregroundLighting: z.number().min(0).max(1).default(0.4),
        customSkyBase64: b64.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push(
          await aiSkyReplace(doc, input.preset, input.foregroundLighting, input.customSkyBase64),
        );
        recordProvenance(doc, 'sky-replacement', 'dockflow-generative', { generated: true });
        return doc;
      }),
    ),
  aiNeuralFilter: protectedProcedure
    .input(
      layerInput.extend({
        filter: z.enum([
          'skin-smoothing',
          'jpeg-artifacts',
          'photo-restoration',
          'colorize',
          'depth-blur',
          'harmonization',
          'landscape-mixer',
          'style-transfer',
          'makeup-transfer',
          'smart-portrait',
          'depth-haze',
          'colour-transfer',
          'denoise',
          'enhance-detail',
        ]),
        strength: z.number().min(0).max(1).default(0.7),
        preset: z.string().max(40).optional(),
        referenceLayerId: z.string().optional(),
        output: z.enum(['current', 'new-layer', 'smart-filter', 'mask']).default('new-layer'),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        const raw = await aiRawOf(layer.pngBase64);
        const reference = input.referenceLayerId
          ? (await aiRawOf(layerOf(doc, input.referenceLayerId).pngBase64)).data
          : undefined;
        const out = await neuralFilterRaw(
          raw.data,
          raw.width,
          raw.height,
          input.filter,
          input.strength,
          reference,
          input.preset,
        );
        const pngBase64 = await aiPngOf(out, raw.width, raw.height);
        if (input.output === 'current') layer.pngBase64 = pngBase64;
        else if (input.output === 'mask') {
          layer.maskPngBase64 = pngBase64;
          layer.maskEnabled = true;
        } else
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `Neural: ${input.filter}`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64,
          });
        recordProvenance(doc, `neural-${input.filter}`, 'dockflow-neural', { generated: true });
        return doc;
      }),
    ),
  aiGenerativeFill: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        prompt: z.string().min(1).max(500),
        seed: z.number().int().optional(),
        variations: z.number().int().min(1).max(6).default(3),
        referenceLayerId: z.string().optional(),
        remove: z.boolean().default(false),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await aiGenerativeFill(doc, input.prompt, input);
        doc.layers.push(layer);
        recordProvenance(
          doc,
          input.remove ? 'generative-remove' : 'generative-fill',
          'dockflow-generative',
          {
            prompt: input.prompt,
            seed: layer.generative?.seed,
            generated: true,
          },
        );
        return doc;
      }),
    ),
  aiGenerativeExpand: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        prompt: z.string().min(1).max(500),
        left: z.number().int().min(0).max(4096).default(0),
        top: z.number().int().min(0).max(4096).default(0),
        right: z.number().int().min(0).max(4096).default(0),
        bottom: z.number().int().min(0).max(4096).default(0),
        seed: z.number().int().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await aiGenerativeExpand(doc, input.prompt, input, input.seed);
        doc.layers.push(layer);
        recordProvenance(doc, 'generative-expand', 'dockflow-generative', {
          prompt: input.prompt,
          seed: layer.generative?.seed,
          generated: true,
        });
        return doc;
      }),
    ),
  aiSelectVariation: protectedProcedure
    .input(
      layerInput.extend({
        index: z.number().int().min(0).max(5),
        rating: z.number().int().min(0).max(5).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        const variation = layer.generative?.variations[input.index];
        if (!layer.generative || !variation)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a generative layer variation' });
        layer.generative.variationIndex = input.index;
        if (input.rating !== undefined) variation.rating = input.rating;
        layer.pngBase64 = variation.pngBase64;
        return doc;
      }),
    ),
  aiUpscale: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        factor: z.number().min(1).max(4).default(2),
        enhance: z.boolean().default(true),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        await aiUpscale(doc, input.factor, input.enhance);
        recordProvenance(doc, `upscale-${input.factor}x`, 'dockflow-upscale', { generated: true });
        return doc;
      }),
    ),
  aiProvenance: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { manifest: provenanceManifest(doc), promptHistory: doc.aiPromptHistory ?? [] };
  }),
  aiVerifyCredentials: protectedProcedure
    .input(z.object({ id: z.string(), pngBase64: b64.optional() }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const embedded = input.pngBase64
        ? extractCredentials(Buffer.from(input.pngBase64, 'base64'))
        : null;
      return { ...verifyProvenance(doc), embedded };
    }),
  aiExportWithCredentials: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const png = embedCredentials(await exportPng(doc), provenanceManifest(doc));
    return { pngBase64: png.toString('base64'), manifest: provenanceManifest(doc) };
  }),
  // --- Slice 9: history, snapshots, analysis & measurement (§18/§19) ---
  historyState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const access = await requireAccess(ctx.session.user.id, input.id);
    const doc = access.doc;
    const history = await loadHistory(access.ownerId, input.id);
    const summarize = (states: HistoryState[]) => states.map((s) => ({ label: s.label, at: s.at }));
    return {
      undoDepth: history.undo.length,
      redoDepth: history.redo.length,
      undoStates: summarize(history.undo),
      redoStates: summarize(history.redo),
      options: historyOptionsOf(doc),
      snapshots: (doc.snapshots ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        kind: s.kind,
        createdAt: s.createdAt,
        width: s.width,
        height: s.height,
        layerCount: s.layers.length,
      })),
      editLog: doc.editLog ?? [],
    };
  }),
  undo: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const access = await requireAccess(userId, input.id, true);
    const history = await loadHistory(access.ownerId, input.id);
    const previous = history.undo.pop();
    if (!previous) return load(userId, input.id);
    history.redo.push({
      label: previous.label,
      at: new Date().toISOString(),
      doc: await load(userId, input.id),
    });
    await storeHistory(access.ownerId, input.id, history);
    return store(userId, previous.doc);
  }),
  redo: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const access = await requireAccess(userId, input.id, true);
    const history = await loadHistory(access.ownerId, input.id);
    const next = history.redo.pop();
    if (!next) return load(userId, input.id);
    history.undo.push({
      label: next.label,
      at: new Date().toISOString(),
      doc: await load(userId, input.id),
    });
    await storeHistory(access.ownerId, input.id, history);
    return store(userId, next.doc);
  }),
  /** Click-to-revert: negative steps undo, positive steps redo. */
  historyJump: protectedProcedure
    .input(z.object({ id: z.string(), steps: z.number().int().min(-200).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const access = await requireAccess(userId, input.id, true);
      const history = await loadHistory(access.ownerId, input.id);
      let current = await load(userId, input.id);
      let remaining = input.steps;
      while (remaining < 0 && history.undo.length) {
        const previous = history.undo.pop()!;
        history.redo.push({ label: previous.label, at: new Date().toISOString(), doc: current });
        current = previous.doc;
        remaining++;
      }
      while (remaining > 0 && history.redo.length) {
        const next = history.redo.pop()!;
        history.undo.push({ label: next.label, at: new Date().toISOString(), doc: current });
        current = next.doc;
        remaining--;
      }
      await storeHistory(access.ownerId, input.id, history);
      return store(userId, current);
    }),
  purgeHistory: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const access = await requireAccess(ctx.session.user.id, input.id, true);
    await storeHistory(access.ownerId, input.id, { undo: [], redo: [] });
    return { purged: true };
  }),
  setHistoryOptions: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        states: z.number().int().min(1).max(1000).optional(),
        autoFirstSnapshot: z.boolean().optional(),
        snapshotOnSave: z.boolean().optional(),
        nonLinear: z.boolean().optional(),
        visibilityUndoable: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.historyOptions = clampHistoryOptions({ ...historyOptionsOf(doc), ...input });
          return doc;
        },
        'History options',
      ),
    ),
};
