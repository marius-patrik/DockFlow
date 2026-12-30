import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  bindingsForEvent,
  exportActionSetFile,
  importActionSetFile,
  normalizeAutomationState,
  sampleActionSets,
  validatePluginManifest,
} from '@dockflow/plugin-image/functions/image-automation';
import {
  clampTimeline,
  DEFAULT_TIMELINE,
  parseDataSetCsv,
  validateDataSets,
} from '@dockflow/plugin-image/functions/image-timeline';
import {
  activeWorkspace,
  allWorkspaces,
  deleteCustomWorkspace,
  IMAGE_MENUS,
  IMAGE_PANELS,
  normalizeMenuCustomisation,
  preferenceDiffs,
  resetWorkspace,
  saveCustomWorkspace,
  shortcutConflicts,
  toggleWorkspacePanel,
} from '@dockflow/plugin-image/functions/image-workspace';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  contactSheet,
  imageProcessor,
  pdfPresentation,
  picturePackage,
  playAction,
} from '../image-automation';
import { compositeRaw } from '../image-core';
import { runImageScript, runPlugin } from '../image-scripting';
import {
  applyDataSet,
  exportAnimatedGif,
  exportTimelineVideo,
  heightfieldObj,
  normalMapFromLayer,
} from '../image-timeline';
import { listFonts } from '../image-type-shape';
import { loadWorkspaceState, saveWorkspaceState } from '../image-workspace';
import { protectedProcedure } from '../procedure';
import { idInput, layerInput, layerOf, load, mutate } from './shared';

export const imageProceduresPart06 = {
  setAudioTrack: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().max(200).default('Audio'),
        volume: z.number().min(0).max(2).default(1),
        fadeInSec: z.number().min(0).max(60).default(0),
        fadeOutSec: z.number().min(0).max(60).default(0),
        muted: z.boolean().default(false),
        dataBase64: z
          .string()
          .max(48 * 1024 * 1024)
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const timeline = doc.timeline ?? structuredClone(DEFAULT_TIMELINE);
          timeline.audio = {
            name: input.name,
            volume: input.volume,
            fadeInSec: input.fadeInSec,
            fadeOutSec: input.fadeOutSec,
            muted: input.muted,
            ...(input.dataBase64
              ? { dataBase64: input.dataBase64 }
              : timeline.audio?.dataBase64
                ? { dataBase64: timeline.audio.dataBase64 }
                : {}),
          };
          doc.timeline = clampTimeline(timeline);
          return doc;
        },
        'Audio track',
      ),
    ),
  exportGif: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        dither: z.boolean().default(true),
        width: z.number().int().min(1).max(16384).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
      const gif = await exportAnimatedGif(doc, timeline, input);
      return { gifBase64: gif.toString('base64'), bytes: gif.length };
    }),
  exportVideo: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(['mp4', 'webm']).default('mp4'),
        fps: z.number().min(1).max(60).optional(),
        width: z.number().int().min(2).max(16384).optional(),
        range: z.object({ startSec: z.number().min(0), endSec: z.number().positive() }).optional(),
        alpha: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const timeline = clampTimeline(doc.timeline ?? structuredClone(DEFAULT_TIMELINE));
      const video = await exportTimelineVideo(doc, timeline, input);
      return { videoBase64: video.toString('base64'), bytes: video.length, format: input.format };
    }),
  normalMapLayer: protectedProcedure
    .input(layerInput.extend({ strength: z.number().min(0.1).max(10).default(2) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          const layer = layerOf(doc, input.layerId);
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `${layer.name} normal map`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await normalMapFromLayer(doc, layer, input.strength),
          });
          return doc;
        },
        'Generate normal map',
      ),
    ),
  heightfieldObj: protectedProcedure
    .input(
      layerInput.extend({
        depth: z.number().min(0.01).max(100).default(1),
        step: z.number().int().min(1).max(1024).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const layer = layerOf(doc, input.layerId);
      return { obj: await heightfieldObj(doc, layer, input) };
    }),
  defineVariable: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(100),
        kind: z.enum(['visibility', 'text', 'pixel']),
        layerId: z.string(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          layerOf(doc, input.layerId);
          doc.variables = [
            ...(doc.variables ?? []).filter((v) => v.name !== input.name),
            { id: crypto.randomUUID(), name: input.name, kind: input.kind, layerId: input.layerId },
          ];
          return doc;
        },
        'Define variable',
      ),
    ),
  deleteVariable: protectedProcedure
    .input(z.object({ id: z.string(), variableId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.variables = (doc.variables ?? []).filter((v) => v.id !== input.variableId);
          return doc;
        },
        'Delete variable',
      ),
    ),
  importDataSets: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        csv: z.string().max(4 * 1024 * 1024),
        replace: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const parsed = parseDataSetCsv(input.csv);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          const sets = parsed.rows.map((row) => ({ ...row, id: crypto.randomUUID() }));
          d.dataSets = input.replace ? sets : [...(d.dataSets ?? []), ...sets];
          return d;
        },
        'Import data sets',
      );
      return {
        doc,
        variables: parsed.variables,
        issues: validateDataSets(doc.variables ?? [], doc.dataSets ?? []),
      };
    }),
  applyDataSet: protectedProcedure
    .input(z.object({ id: z.string(), dataSetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      let report: { applied: string[]; skipped: string[] } = { applied: [], skipped: [] };
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const set = (d.dataSets ?? []).find((s) => s.id === input.dataSetId);
          if (!set) throw new TRPCError({ code: 'NOT_FOUND', message: 'Data set not found' });
          const result = await applyDataSet(d, d.variables ?? [], set);
          report = { applied: result.applied, skipped: result.skipped };
          return result.doc;
        },
        'Apply data set',
      );
      return { doc, ...report };
    }),
  exportDataSets: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    const files = [];
    for (const set of doc.dataSets ?? []) {
      const { doc: applied } = await applyDataSet(doc, doc.variables ?? [], set);
      const raw = await compositeRaw(applied);
      const { default: sharp } = await import('sharp');
      const png = await sharp(raw.data, {
        raw: { width: raw.width, height: raw.height, channels: 4 },
      })
        .png()
        .toBuffer();
      files.push({
        name: `${set.name.replace(/[^\w-]+/g, '_')}.png`,
        pngBase64: png.toString('base64'),
      });
    }
    return { files };
  }),
  // --- Slice 11: actions / batch / scripts / plugins (§21) ---
  automationState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { automation: normalizeAutomationState(doc.automation), sampleSets: sampleActionSets() };
  }),
  saveAutomation: protectedProcedure
    .input(z.object({ id: z.string(), automation: z.unknown() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          doc.automation = normalizeAutomationState(input.automation as never);
          return doc;
        },
        'Save automation',
      ),
    ),
  playAction: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        actionId: z.string().max(200),
        mode: z.enum(['accelerated', 'step-by-step', 'pause']).optional(),
        pauseMs: z.number().int().min(0).max(60000).optional(),
        confirmStops: z.boolean().optional(),
        useSampleSets: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let report = {
        log: [] as string[],
        warnings: [] as string[],
        stoppedAt: undefined as string | undefined,
      };
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const sets = [
            ...normalizeAutomationState(d.automation).actionSets,
            ...(input.useSampleSets ? sampleActionSets() : []),
          ];
          const result = await playAction(d, sets, input.actionId, input);
          report = { log: result.log, warnings: result.warnings, stoppedAt: result.stoppedAt };
          return result.doc;
        },
        `Play action ${input.actionId}`,
      );
      return { doc, ...report };
    }),
  exportActionSet: protectedProcedure
    .input(z.object({ id: z.string(), setId: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const set =
        normalizeAutomationState(doc.automation).actionSets.find((s) => s.id === input.setId) ??
        sampleActionSets().find((s) => s.id === input.setId);
      if (!set) throw new TRPCError({ code: 'NOT_FOUND', message: 'Action set not found' });
      return {
        name: `${set.name.replace(/[^\w-]+/g, '_')}.atn`,
        content: exportActionSetFile(set),
      };
    }),
  importActionSet: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        content: z.string().max(4 * 1024 * 1024),
        replace: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const sets = importActionSetFile(input.content);
          const state = normalizeAutomationState(doc.automation);
          doc.automation = {
            ...state,
            actionSets: input.replace ? sets : [...state.actionSets, ...sets],
          };
          return doc;
        },
        'Import action set',
      ),
    ),
  batchProcess: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.string()).min(1).max(50),
        actionId: z.string().max(200).optional(),
        useSampleSets: z.boolean().optional(),
        formats: z
          .array(
            z.object({
              format: z.enum(['jpeg', 'psd', 'tiff', 'png', 'webp']),
              quality: z.number().int().min(1).max(100).optional(),
              resizeToFit: z
                .object({
                  width: z.number().int().min(1).max(16384),
                  height: z.number().int().min(1).max(16384),
                })
                .optional(),
              convertToSrgb: z.boolean().optional(),
            }),
          )
          .min(1)
          .max(5),
        nameTemplate: z.string().max(200).optional(),
        startSerial: z.number().int().min(0).max(100000).optional(),
        copyright: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      const sets = [
        ...normalizeAutomationState(docs[0]?.automation).actionSets,
        ...(input.useSampleSets ? sampleActionSets() : []),
      ];
      return imageProcessor(docs, sets, {
        formats: input.formats,
        naming: { template: input.nameTemplate ?? '{name}', startSerial: input.startSerial },
        copyright: input.copyright,
        actionId: input.actionId,
      });
    }),
  runDroplet: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        dropletId: z.string().max(200),
        ids: z.array(z.string()).min(1).max(50),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const owner = await load(ctx.session.user.id, input.id);
      const state = normalizeAutomationState(owner.automation);
      const droplet = state.droplets.find((d) => d.id === input.dropletId);
      if (!droplet) throw new TRPCError({ code: 'NOT_FOUND', message: 'Droplet not found' });
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      return imageProcessor(docs, [...state.actionSets, ...sampleActionSets()], {
        ...droplet.processor,
        actionId: droplet.actionId ?? droplet.processor.actionId,
      });
    }),
  runScript: protectedProcedure
    .input(z.object({ id: z.string(), script: z.string().max(100000) }))
    .mutation(async ({ ctx, input }) => {
      let report = { log: [] as string[], operations: [] as string[] };
      const workspace = await loadWorkspaceState(ctx.session.user.id).catch((error: unknown) => {
        ignoreCaughtError(
          'run script in image',
          error,
          'malformed or absent input is an expected validation outcome',
        );
        return null;
      });
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const result = await runImageScript(d, input.script, {
            fonts: listFonts().map((f) => f.family),
            preferences: workspace
              ? (workspace.preferences as unknown as Record<string, unknown>)
              : {},
          });
          report = { log: result.log, operations: result.operations };
          return result.doc;
        },
        'Run script',
      );
      return { doc, ...report };
    }),
  triggerScriptEvent: protectedProcedure
    .input(z.object({ id: z.string(), event: z.string().max(60) }))
    .mutation(async ({ ctx, input }) => {
      const ran: string[] = [];
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const state = normalizeAutomationState(d.automation);
          let current = d;
          for (const binding of bindingsForEvent(state.scriptEvents, input.event)) {
            if (binding.actionId) {
              current = (
                await playAction(
                  current,
                  [...state.actionSets, ...sampleActionSets()],
                  binding.actionId,
                  {
                    confirmStops: true,
                  },
                )
              ).doc;
              ran.push(`action:${binding.actionId}`);
            }
            if (binding.script) {
              current = (await runImageScript(current, binding.script)).doc;
              ran.push(`script:${binding.id}`);
            }
          }
          return current;
        },
        `Script event ${input.event}`,
      );
      return { doc, ran };
    }),
  registerPlugin: protectedProcedure
    .input(z.object({ id: z.string(), manifest: z.unknown() }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          const { plugin, errors } = validatePluginManifest(input.manifest);
          if (!plugin) throw new TRPCError({ code: 'BAD_REQUEST', message: errors.join('; ') });
          const state = normalizeAutomationState(doc.automation);
          doc.automation = {
            ...state,
            plugins: [...state.plugins.filter((p) => p.id !== plugin.id), plugin],
          };
          return doc;
        },
        'Register plugin',
      ),
    ),
  runPlugin: protectedProcedure
    .input(z.object({ id: z.string(), pluginId: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      let report = {
        log: [] as string[],
        ok: true,
        error: undefined as string | undefined,
        exportFormat: undefined as string | undefined,
      };
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (d) => {
          const plugin = normalizeAutomationState(d.automation).plugins.find(
            (p) => p.id === input.pluginId,
          );
          if (!plugin) throw new TRPCError({ code: 'NOT_FOUND', message: 'Plugin not found' });
          const result = await runPlugin(d, plugin);
          report = {
            log: result.log,
            ok: result.ok,
            error: result.error,
            exportFormat: result.exportFormat,
          };
          return result.doc;
        },
        `Run plugin ${input.pluginId}`,
      );
      return { doc, ...report };
    }),
  contactSheet: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.string()).min(1).max(100),
        columns: z.number().int().min(1).max(12).optional(),
        labels: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      const png = await contactSheet(docs, input);
      return { name: 'contact-sheet.png', pngBase64: png.toString('base64') };
    }),
  picturePackage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        sizes: z
          .array(
            z.object({
              width: z.number().int().min(10).max(2000),
              height: z.number().int().min(10).max(2000),
              count: z.number().int().min(1).max(24),
            }),
          )
          .min(1)
          .max(8),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const png = await picturePackage(doc, input.sizes);
      return { name: 'picture-package.png', pngBase64: png.toString('base64') };
    }),
  pdfPresentation: protectedProcedure
    .input(z.object({ ids: z.array(z.string()).min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const docs = [];
      for (const id of input.ids) docs.push(await load(ctx.session.user.id, id));
      const pdf = await pdfPresentation(docs);
      return { name: 'presentation.pdf', dataBase64: pdf.toString('base64') };
    }),
  // --- Slice 12: workspace, preferences, performance (§22/§23/§25) ---
  workspaceState: protectedProcedure.query(async ({ ctx }) => {
    const state = await loadWorkspaceState(ctx.session.user.id);
    return {
      state,
      workspaces: allWorkspaces(state),
      active: activeWorkspace(state),
      panels: IMAGE_PANELS,
      menus: IMAGE_MENUS,
      shortcutConflicts: shortcutConflicts(state.shortcutSet.bindings),
      preferenceDiffs: preferenceDiffs(state.preferences),
    };
  }),
  setActiveWorkspace: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      if (!allWorkspaces(state).some((w) => w.id === input.workspaceId)) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Workspace not found' });
      }
      return saveWorkspaceState(ctx.session.user.id, {
        ...state,
        activeWorkspaceId: input.workspaceId,
      });
    }),
  saveWorkspace: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        panels: z.array(z.string().max(60)).max(60),
        iconicPanels: z.array(z.string().max(60)).max(60).optional(),
        optionsBar: z.boolean().optional(),
        toolbar: z.enum(['single', 'double', 'simplified']).optional(),
        shortcut: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, saveCustomWorkspace(state, input));
    }),
  deleteWorkspace: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(
        ctx.session.user.id,
        deleteCustomWorkspace(state, input.workspaceId),
      );
    }),
  resetWorkspace: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, resetWorkspace(state, input.workspaceId));
    }),
  toggleWorkspacePanel: protectedProcedure
    .input(z.object({ workspaceId: z.string().max(80), panelId: z.string().max(60) }))
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      if (state.locked) throw new TRPCError({ code: 'FORBIDDEN', message: 'Workspace is locked' });
      return saveWorkspaceState(
        ctx.session.user.id,
        toggleWorkspacePanel(state, input.workspaceId, input.panelId),
      );
    }),
  setWorkspaceFlags: protectedProcedure
    .input(
      z.object({
        locked: z.boolean().optional(),
        presentationMode: z.boolean().optional(),
        touchWorkspace: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, { ...state, ...omitUndefined(input) });
    }),
  saveMenuCustomisation: protectedProcedure
    .input(
      z.object({
        hidden: z.array(z.string().max(120)).max(200),
        colours: z.record(z.string().max(120), z.string().max(20)),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const state = await loadWorkspaceState(ctx.session.user.id);
      return saveWorkspaceState(ctx.session.user.id, {
        ...state,
        menuCustomisation: normalizeMenuCustomisation(input),
      });
    }),
};
