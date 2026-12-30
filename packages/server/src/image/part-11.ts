import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import {
  exportExtrasSummary,
  lutFormatStatus,
  searchExportExtrasCases,
} from '@dockflow/plugin-image/functions/image-export-extras';
import {
  filtersSummary,
  searchFiltersCases,
} from '@dockflow/plugin-image/functions/image-filters/catalogue';
import {
  generatorSummary,
  normalizeGeneratorHook,
  searchGeneratorCases,
} from '@dockflow/plugin-image/functions/image-generators';
import { historySummary, searchHistoryCases } from '@dockflow/plugin-image/functions/image-history';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { importImage } from '../image-core';
import {
  exportColourLookup as exportColourLookupFile,
  exportPaths as exportPathsFile,
  packageDocument as packageDocumentFile,
} from '../image-export-extras';
import {
  filtersPreview,
  filtersProbe,
  filtersReport,
  verifyFilters as verifyFiltersCases,
} from '../image-filters-verify';
import {
  documentGeneratorState,
  exportArtboards,
  exportAs,
  exportLayerComps,
  exportLayersToFiles,
  generatorPlan,
  loadGeneratorState,
  quickExport,
  runGenerators,
  saveGeneratorState,
} from '../image-generators';
import {
  historyPreview,
  historyProbe,
  historyReport,
  verifyHistory,
} from '../image-history-verify';
import { renderSamplePng } from '../image-presets';
import { type PreviewRetouchTool, retouchPreview } from '../image-retouch-verify';
import { verifyMatrices } from '../image-verification';
import { protectedProcedure } from '../procedure';
import { dirFor, exportSettingsInput, idInput, load, store } from './shared';

export const imageProceduresPart11 = {
  retouchPreview: protectedProcedure
    .input(
      idInput.extend({
        tool: z.enum(['spot-heal', 'clone', 'dodge', 'burn', 'sponge', 'dust']),
        amount: z.number().min(-100).max(100),
      }),
    )
    .query(async ({ ctx, input }) =>
      retouchPreview(await load(ctx.session.user.id, input.id), {
        tool: input.tool as PreviewRetouchTool,
        amount: input.amount,
      }),
    ),
  // --- Slice 37: history, undo & snapshots verification (§52) ---
  historyCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchHistoryCases(input?.query ?? ''),
      summary: historySummary(),
    })),
  verifyHistory: protectedProcedure.query(() => verifyHistory()),
  historyProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return historyProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  historyReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => historyReport(await load(ctx.session.user.id, input.id))),
  historyPreview: protectedProcedure
    .input(
      idInput.extend({
        steps: z.number().int().min(-10).max(10),
        nonLinear: z.boolean(),
      }),
    )
    .query(async ({ ctx, input }) =>
      historyPreview(await load(ctx.session.user.id, input.id), {
        steps: input.steps,
        nonLinear: input.nonLinear,
      }),
    ),

  // --- Slice 35: generators & asset export (§1) ---
  generatorCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(async ({ ctx, input }) => {
      const state = await loadGeneratorState(dirFor(ctx.session.user.id));
      return {
        cases: searchGeneratorCases(input?.query ?? ''),
        summary: generatorSummary(),
        quickExport: state.quickExport,
        hooks: state.hooks,
      };
    }),
  generatorPlan: protectedProcedure
    .input(idInput.extend({ includeHidden: z.boolean().optional() }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const state = await loadGeneratorState(dirFor(ctx.session.user.id));
      return {
        ...generatorPlan(doc, input.includeHidden),
        state: documentGeneratorState(state, doc),
      };
    }),
  setGeneratorsEnabled: protectedProcedure
    .input(
      idInput.extend({
        enabled: z.boolean(),
        folder: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const accountDir = dirFor(ctx.session.user.id);
      const state = await loadGeneratorState(accountDir);
      const entry = documentGeneratorState(state, doc);
      state.documents[doc.id] = {
        enabled: input.enabled,
        folder: input.folder ?? entry.folder,
        lastRunAt: entry.lastRunAt,
        lastAssets: entry.lastAssets,
      };
      await saveGeneratorState(accountDir, state);
      // Enabling runs the generators immediately (auto-export).
      const run = input.enabled ? await runGenerators(accountDir, doc) : null;
      return { state: documentGeneratorState(await loadGeneratorState(accountDir), doc), run };
    }),
  runGenerators: protectedProcedure
    .input(
      idInput.extend({
        folder: z.string().max(300).optional(),
        includeHidden: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      runGenerators(dirFor(ctx.session.user.id), await load(ctx.session.user.id, input.id), {
        folder: input.folder,
        includeHidden: input.includeHidden,
        queue: input.queue,
      }),
    ),
  exportLayersToFiles: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        folder: z.string().max(300).optional(),
        includeHidden: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      exportLayersToFiles(
        dirFor(ctx.session.user.id),
        await load(ctx.session.user.id, input.id),
        omitUndefined(input.settings ?? {}),
        { folder: input.folder, includeHidden: input.includeHidden, queue: input.queue },
      ),
    ),
  exportArtboards: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        folder: z.string().max(300).optional(),
        toPdf: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await exportArtboards(
          dirFor(ctx.session.user.id),
          await load(ctx.session.user.id, input.id),
          omitUndefined(input.settings ?? {}),
          { folder: input.folder, toPdf: input.toPdf, queue: input.queue },
        );
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  exportLayerComps: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        folder: z.string().max(300).optional(),
        toPdf: z.boolean().optional(),
        queue: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await exportLayerComps(
          dirFor(ctx.session.user.id),
          await load(ctx.session.user.id, input.id),
          omitUndefined(input.settings ?? {}),
          { folder: input.folder, toPdf: input.toPdf, queue: input.queue },
        );
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  quickExport: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        location: z.enum(['assets-folder', 'document-folder', 'custom']).optional(),
        folder: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      quickExport(
        dirFor(ctx.session.user.id),
        await load(ctx.session.user.id, input.id),
        omitUndefined({
          ...(input.settings ?? {}),
          location: input.location,
          folder: input.folder,
        }),
      ),
    ),
  exportAs: protectedProcedure
    .input(
      idInput.extend({
        settings: exportSettingsInput.optional(),
        layerId: z.string().max(64).optional(),
        artboardId: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await exportAs(
          await load(ctx.session.user.id, input.id),
          omitUndefined(input.settings ?? {}),
          {
            layerId: input.layerId,
            artboardId: input.artboardId,
          },
        );
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  generatorHooks: protectedProcedure
    .input(
      z.object({
        hooks: z
          .array(
            z.object({
              id: z.string().max(64),
              name: z.string().max(100).optional(),
              stage: z.enum(['before-encode', 'after-encode']),
              action: z.enum([
                'set-quality',
                'set-scale',
                'add-suffix',
                'strip-metadata',
                'embed-profile',
                'skip-format',
              ]),
              value: z.string().max(100).optional(),
              enabled: z.boolean().optional(),
            }),
          )
          .max(32)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const accountDir = dirFor(ctx.session.user.id);
      const state = await loadGeneratorState(accountDir);
      if (input.hooks) {
        state.hooks = input.hooks
          .map(normalizeGeneratorHook)
          .filter((hook): hook is NonNullable<typeof hook> => hook !== null);
        await saveGeneratorState(accountDir, state);
      }
      return { hooks: state.hooks };
    }),
  verifyMatrices: protectedProcedure
    .input(
      z
        .object({
          section: z.enum(['blend', 'adjustments', 'export', 'panels', 'sizes']).optional(),
        })
        .optional(),
    )
    .query(({ input }) => verifyMatrices(input?.section)),
  // --- Slice 38: export extras (§1) + filters verification (§53) ---
  exportExtrasCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      summary: exportExtrasSummary(),
      cases: searchExportExtrasCases(input?.query ?? ''),
      lutFormats: (['cube', '3dl', 'look', 'icc'] as const).map((format) =>
        lutFormatStatus(format),
      ),
    })),
  exportColourLookup: protectedProcedure
    .input(
      z.object({
        id: z.string().max(64),
        format: z.enum(['cube', '3dl', 'look', 'icc']).optional(),
        size: z.number().int().min(2).max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      exportColourLookupFile(await load(ctx.session.user.id, input.id), input),
    ),
  packageDocument: protectedProcedure
    .input(z.object({ id: z.string().max(64), folder: z.string().max(1024).optional() }))
    .mutation(async ({ ctx, input }) =>
      packageDocumentFile(dirFor(ctx.session.user.id), await load(ctx.session.user.id, input.id), {
        folder: input.folder,
      }),
    ),
  exportPaths: protectedProcedure
    .input(z.object({ id: z.string().max(64), format: z.enum(['ai', 'eps']).optional() }))
    .mutation(async ({ ctx, input }) =>
      exportPathsFile(await load(ctx.session.user.id, input.id), input),
    ),
  filtersCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      summary: filtersSummary(),
      cases: searchFiltersCases(input?.query ?? ''),
    })),
  filtersReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => filtersReport(await load(ctx.session.user.id, input.id))),
  filtersPreview: protectedProcedure
    .input(
      z.object({
        id: z.string().max(64),
        filter: z.enum([
          'gaussian-blur',
          'motion-blur',
          'sharpen',
          'emboss',
          'find-edges',
          'mosaic',
          'add-noise',
          'clouds',
          'solarize',
          'twirl',
        ]),
        amount: z.number().min(0).max(100),
      }),
    )
    .query(async ({ ctx, input }) =>
      filtersPreview(await load(ctx.session.user.id, input.id), input),
    ),
  filtersProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return filtersProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  verifyFiltersCases: protectedProcedure.query(() => {
    const { total, passed, probes } = verifyFiltersCases();
    return { total, passed, results: probes };
  }),
  openSample: protectedProcedure
    .input(z.object({ sampleId: z.string().max(100) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const { name, png } = await renderSamplePng(input.sampleId);
        return store(ctx.session.user.id, await importImage(name, png));
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
};
