import {
  clipboardPlan,
  contrastGrade,
  contrastRatio,
  DIACRITICS_SAMPLE,
  decodeAco,
  decodeAse,
  describeDocument,
  describeLayer,
  detectFormat,
  dropPlan,
  encodeAco,
  encodeAse,
  FORMAT_REGISTRY,
  formatLocaleBytes,
  formatLocaleDate,
  formatLocaleNumber,
  generateCubeLut,
  HIGH_CONTRAST_PALETTE,
  hexToRgb,
  KEYBOARD_COMMANDS,
  layerAnnouncement,
  nextFocusRegion,
  parseCubeLut,
  psdFidelityReport,
  rtlPlan,
  serializeCubeLut,
  toolTooltip,
} from '@dockflow/plugin-image/functions/image-access-formats';
import {
  activePresence,
  commentSummary,
  documentFonts,
  effectiveRole,
  fontSyncStatus,
  licenseStockAsset,
  responsiveStatus,
  STOCK_ASSETS,
  searchStock,
  shareLibrary,
  stockWatermarkPlan,
  teamWorkspaceSummary,
} from '@dockflow/plugin-image/functions/image-collaboration';
import {
  applyMenuCustomisation,
  blendModeForLetter,
  cycleBlendMode,
  cycleTool,
  shortcutConflicts as engineShortcutConflicts,
  menuSummary,
  numberKeyPercent,
  SHORTCUT_CATALOGUE,
  searchMenus,
  searchShortcuts,
  shortcutForPlatform,
  TOOL_GROUPS,
  validateShortcutSet,
} from '@dockflow/plugin-image/functions/image-engine';
import {
  searchToolOptions,
  TOOL_OPTIONS_CATALOGUE,
} from '@dockflow/plugin-image/functions/image-options';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  listCollaborationStates,
  renderStockAsset,
  saveCollaborationState,
} from '../image-collaboration';
import {
  cancelJob,
  dirtyTiles,
  documentChecksum,
  engineReport,
  jobResult,
  journalFor,
  listJobs,
  queueBackgroundExport,
  recordJournal,
  renderMip,
  renderTile,
} from '../image-engine';
import {
  EXPORT_FORMATS,
  exportDocumentFormat,
  importDocumentFormat,
  loadAccessibilityPrefs,
  lutLayerPng,
  saveAccessibilityPrefs,
} from '../image-formats';
import { loadColourPolicy } from '../image-icc';
import { listFonts } from '../image-type-shape';
import { protectedProcedure } from '../procedure';
import { collabFor, idInput, load, mutate, store } from './shared';

export const imageProceduresPart08 = {
  shareLibrary: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120),
        kind: z.enum([
          'library',
          'presets',
          'swatches',
          'brushes',
          'gradients',
          'styles',
          'actions',
        ]),
        visibility: z.enum(['team', 'invite-only']),
        sharedWith: z
          .array(
            z.object({
              email: z.string().max(200),
              role: z.enum(['viewer', 'commenter', 'editor']),
            }),
          )
          .max(100),
        itemCount: z.number().int().min(0).max(100000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { state } = await collabFor(ctx.session.user, input.id, true);
      const saved = await saveCollaborationState(
        shareLibrary(state, {
          id: crypto.randomUUID(),
          name: input.name,
          kind: input.kind,
          ownerId: ctx.session.user.id,
          visibility: input.visibility,
          sharedWith: input.sharedWith,
          itemCount: input.itemCount,
        }),
      );
      return { libraries: saved.libraries };
    }),
  sharedLibraries: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.session.user;
    const libraries = [];
    for (const state of await listCollaborationStates()) {
      for (const library of state.libraries) {
        if (
          library.ownerId === user.id ||
          library.visibility === 'team' ||
          library.sharedWith.some((s) => s.email === user.email.toLowerCase())
        ) {
          libraries.push({ ...library, documentId: state.documentId });
        }
      }
    }
    return libraries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }),
  documentFonts: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    const used = documentFonts(access.doc.layers);
    const available = listFonts().map((f) => f.family);
    return {
      used,
      available,
      activated: state.activatedFonts,
      status: fontSyncStatus(used, available, state.activatedFonts),
    };
  }),
  activateFont: protectedProcedure
    .input(z.object({ id: z.string(), family: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const { access, state } = await collabFor(ctx.session.user, input.id, true);
      const available = listFonts().map((f) => f.family);
      const match = available.find((f) => f.toLowerCase() === input.family.toLowerCase());
      if (!match) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Font ${input.family} is not in the server font library`,
        });
      }
      const saved = await saveCollaborationState({
        ...state,
        activatedFonts: [...new Set([...state.activatedFonts, match])],
      });
      return {
        activated: saved.activatedFonts,
        status: fontSyncStatus(documentFonts(access.doc.layers), available, saved.activatedFonts),
      };
    }),
  searchStock: protectedProcedure
    .input(
      z.object({ query: z.string().max(200).optional(), category: z.string().max(80).optional() }),
    )
    .query(({ input }) => ({
      assets: searchStock(input.query ?? '', input.category),
      categories: [...new Set(STOCK_ASSETS.map((a) => a.category))],
    })),
  stockPreview: protectedProcedure
    .input(z.object({ assetId: z.string(), width: z.number().int().min(64).max(1200).optional() }))
    .query(async ({ input }) => {
      const asset = STOCK_ASSETS.find((a) => a.id === input.assetId);
      if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Stock asset not found' });
      const png = await renderStockAsset(asset, { width: input.width ?? 640, watermark: true });
      return { asset, plan: stockWatermarkPlan(asset, false), pngBase64: png.toString('base64') };
    }),
  placeStock: protectedProcedure
    .input(z.object({ id: z.string(), assetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const asset = STOCK_ASSETS.find((a) => a.id === input.assetId);
      if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Stock asset not found' });
      const { state } = await collabFor(ctx.session.user, input.id, true);
      const licensed = state.licenses.some((l) => l.assetId === asset.id);
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (current) => {
          const png = await renderStockAsset(asset, {
            width: current.width,
            height: current.height,
            watermark: !licensed,
          });
          current.layers.push({
            id: crypto.randomUUID(),
            name: asset.title,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: png.toString('base64'),
            stock: { assetId: asset.id, licensed },
          });
          return current;
        },
        `Place stock ${asset.title}`,
      );
      return { doc, plan: stockWatermarkPlan(asset, licensed) };
    }),
  licenseStock: protectedProcedure
    .input(z.object({ id: z.string(), assetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const asset = STOCK_ASSETS.find((a) => a.id === input.assetId);
      if (!asset) throw new TRPCError({ code: 'NOT_FOUND', message: 'Stock asset not found' });
      const { state } = await collabFor(ctx.session.user, input.id, true);
      const saved = await saveCollaborationState(
        licenseStockAsset(state, {
          id: crypto.randomUUID(),
          assetId: asset.id,
          licensedBy: ctx.session.user.id,
          terms: asset.license,
        }),
      );
      const doc = await mutate(
        ctx.session.user.id,
        input.id,
        async (current) => {
          for (const layer of current.layers) {
            if (layer.stock?.assetId === asset.id && !layer.stock.licensed) {
              const png = await renderStockAsset(asset, {
                width: current.width,
                height: current.height,
                watermark: false,
              });
              layer.pngBase64 = png.toString('base64');
              layer.stock = { assetId: asset.id, licensed: true };
            }
          }
          return current;
        },
        `License stock ${asset.title}`,
      );
      return { doc, licenses: saved.licenses, plan: stockWatermarkPlan(asset, true) };
    }),
  stockLicenseStatus: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const { access, state } = await collabFor(ctx.session.user, input.id);
    const placed = access.doc.layers
      .filter((l) => l.stock)
      .map((l) => {
        const asset = STOCK_ASSETS.find((a) => a.id === l.stock!.assetId);
        return {
          layerId: l.id,
          layerName: l.name,
          assetId: l.stock!.assetId,
          licensed: l.stock!.licensed,
          plan: asset ? stockWatermarkPlan(asset, l.stock!.licensed) : null,
        };
      });
    return { placed, licenses: state.licenses };
  }),
  teamWorkspace: protectedProcedure.query(async ({ ctx }) => {
    const states = await listCollaborationStates();
    return {
      summary: teamWorkspaceSummary(states, {
        id: ctx.session.user.id,
        email: ctx.session.user.email,
      }),
      documents: states
        .filter(
          (s) =>
            s.ownerId === ctx.session.user.id ||
            effectiveRole(s, { id: ctx.session.user.id, email: ctx.session.user.email }) !== null ||
            s.invites.some((i) => i.email === ctx.session.user.email.toLowerCase()),
        )
        .map((s) => ({
          documentId: s.documentId,
          ownerId: s.ownerId,
          role: effectiveRole(s, { id: ctx.session.user.id, email: ctx.session.user.email }),
          unresolvedComments: commentSummary(s).unresolved,
          presence: activePresence(s).length,
          libraries: s.libraries.length,
          updatedAt: s.updatedAt,
        })),
    };
  }),
  webCompanionStatus: protectedProcedure
    .input(z.object({ width: z.number().min(0).max(20000), touch: z.boolean().optional() }))
    .query(({ input }) => responsiveStatus(input.width, input.touch === true)),
  // --- Slice 14: accessibility, i18n & formats (§25/§26) ---
  accessibilityPrefs: protectedProcedure.query(({ ctx }) =>
    loadAccessibilityPrefs(ctx.session.user.id),
  ),
  saveAccessibilityPrefs: protectedProcedure
    .input(z.object({ prefs: z.record(z.string(), z.unknown()) }))
    .mutation(({ ctx, input }) => saveAccessibilityPrefs(ctx.session.user.id, input.prefs)),
  keyboardCommands: protectedProcedure
    .input(z.object({ locale: z.enum(['en', 'cs', 'sk']).optional() }).optional())
    .query(({ input }) => ({
      commands: KEYBOARD_COMMANDS.map((c) => ({
        id: c.id,
        keys: c.keys,
        group: c.group,
        label: c.label[input?.locale ?? 'en'],
      })),
    })),
  nextFocusRegion: protectedProcedure
    .input(z.object({ current: z.string().max(64), backwards: z.boolean().optional() }))
    .query(({ input }) => ({ region: nextFocusRegion(input.current, input.backwards) })),
  describeDocument: protectedProcedure
    .input(z.object({ id: z.string(), locale: z.enum(['en', 'cs', 'sk']).optional() }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const locale = input.locale ?? 'en';
      return {
        description: describeDocument(doc, locale),
        layers: doc.layers.map((layer) => ({
          id: layer.id,
          name: layer.name,
          description: describeLayer(layer, locale),
          altText: layer.altText ?? null,
        })),
        altText: doc.altText ?? null,
      };
    }),
  setAltText: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string().optional(),
        altText: z.string().max(2000).nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        (doc) => {
          if (input.layerId) {
            const layer = doc.layers.find((l) => l.id === input.layerId);
            if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
            layer.altText = input.altText;
          } else doc.altText = input.altText;
          return doc;
        },
        'Set alt text',
      ),
    ),
  announceLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        action: z.enum(['selected', 'added', 'deleted', 'renamed', 'visibility']),
        locale: z.enum(['en', 'cs', 'sk']).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const layer = doc.layers.find((l) => l.id === input.layerId);
      if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
      return { announcement: layerAnnouncement(input.action, layer, input.locale ?? 'en') };
    }),
  contrastCheck: protectedProcedure
    .input(z.object({ foreground: z.string().max(16), background: z.string().max(16) }))
    .query(({ input }) => {
      const fg = hexToRgb(input.foreground);
      const bg = hexToRgb(input.background);
      if (!fg || !bg) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Use #rrggbb colours' });
      return contrastGrade(contrastRatio(fg, bg));
    }),
  highContrastPalette: protectedProcedure.query(() => HIGH_CONTRAST_PALETTE),
  localeFormat: protectedProcedure
    .input(
      z.object({
        locale: z.enum(['en', 'cs', 'sk']),
        number: z.number().optional(),
        bytes: z.number().min(0).optional(),
        isoDate: z.string().max(64).optional(),
      }),
    )
    .query(({ input }) => ({
      number: input.number === undefined ? null : formatLocaleNumber(input.number, input.locale),
      bytes: input.bytes === undefined ? null : formatLocaleBytes(input.bytes, input.locale),
      date: input.isoDate ? formatLocaleDate(input.isoDate, input.locale) : null,
      diacriticsSample: DIACRITICS_SAMPLE,
    })),
  toolTooltip: protectedProcedure
    .input(z.object({ tool: z.string().max(64), locale: z.enum(['en', 'cs', 'sk']) }))
    .query(({ input }) => toolTooltip(input.tool, input.locale)),
  rtlPlan: protectedProcedure
    .input(z.object({ enabled: z.boolean() }))
    .query(({ input }) => rtlPlan(input.enabled)),
  formatCatalogue: protectedProcedure.query(() => ({ formats: FORMAT_REGISTRY })),
  detectFormat: protectedProcedure
    .input(z.object({ dataBase64: z.string().max(2_000_000) }))
    .query(({ input }) => ({
      format: detectFormat(new Uint8Array(Buffer.from(input.dataBase64, 'base64'))),
    })),
  exportFormat: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(EXPORT_FORMATS),
        quality: z.number().int().min(1).max(100).optional(),
        exrPixelType: z.enum(['half', 'float']).optional(),
        exrCompression: z.enum(['none', 'rle', 'zips', 'zip']).optional(),
        exrAlpha: z.boolean().optional(),
        hdrRle: z.boolean().optional(),
        legacyBitDepth: z
          .union([z.literal(8), z.literal(10), z.literal(12), z.literal(16), z.literal(32)])
          .optional(),
        legacyAlpha: z.boolean().optional(),
        legacyCompression: z.boolean().optional(),
        cineonMode: z.enum(['density', 'rec709']).optional(),
        dpxTransfer: z.enum(['density', 'srgb', 'bt709', 'linear']).optional(),
        jp2BitDepth: z.union([z.literal(8), z.literal(16)]).optional(),
        jp2Alpha: z.boolean().optional(),
        jp2Lossless: z.boolean().optional(),
        jp2CompressionRatio: z.number().gt(1).max(1000).optional(),
        jp2Container: z.enum(['jp2', 'jpx', 'j2k']).optional(),
        jp2ColourSpace: z
          .enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3', 'sycc', 'cmyk'])
          .optional(),
        jp2EmbedProfile: z.boolean().optional(),
        jp2ResolutionDpi: z.number().min(1).max(100_000).optional(),
        jp2CmykGcr: z.number().min(0).max(1).optional(),
        jp2CmykInkLimit: z.number().gt(0).max(4).optional(),
        iccEmbed: z.boolean().optional(),
        iccSpace: z.enum(['document', 'srgb', 'adobe-rgb', 'prophoto', 'display-p3']).optional(),
        jxlLossless: z.boolean().optional(),
        jxlQuality: z.number().int().min(1).max(100).optional(),
        jxlAlpha: z.boolean().optional(),
        jxlEffort: z.number().int().min(1).max(9).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return exportDocumentFormat(
        doc,
        input.format,
        input.quality ?? 90,
        {
          exrPixelType: input.exrPixelType,
          exrCompression: input.exrCompression,
          exrAlpha: input.exrAlpha,
          hdrRle: input.hdrRle,
        },
        {
          bitDepth: input.legacyBitDepth,
          alpha: input.legacyAlpha,
          compression: input.legacyCompression,
          cineonMode: input.cineonMode,
          dpxTransfer: input.dpxTransfer,
        },
        {
          bitDepth: input.jp2BitDepth,
          alpha: input.jp2Alpha,
          lossless: input.jp2Lossless,
          compressionRatio: input.jp2CompressionRatio,
          container: input.jp2Container,
          colourSpace: input.jp2ColourSpace,
          embedProfile: input.jp2EmbedProfile,
          resolutionDpi: input.jp2ResolutionDpi,
          cmykGcr: input.jp2CmykGcr,
          cmykInkLimit: input.jp2CmykInkLimit,
        },
        { embed: input.iccEmbed, space: input.iccSpace },
        {
          lossless: input.jxlLossless,
          quality: input.jxlQuality,
          alpha: input.jxlAlpha,
          effort: input.jxlEffort,
        },
      );
    }),
  importFormat: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        dataBase64: z.string().max(64_000_000),
        profileAction: z.enum(['use-embedded', 'convert', 'assign', 'discard']).optional(),
        workingSpace: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let imported: Awaited<ReturnType<typeof importDocumentFormat>>;
      try {
        imported = await importDocumentFormat(input.name, Buffer.from(input.dataBase64, 'base64'), {
          profileAction: input.profileAction,
          workingSpaceId: input.workingSpace,
          policy: await loadColourPolicy(ctx.session.user.id),
        });
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
      return {
        doc: await store(ctx.session.user.id, imported.doc),
        format: imported.format,
        profile: imported.profile,
      };
    }),
  fidelityReport: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return psdFidelityReport(doc);
  }),
  exportSwatches: protectedProcedure
    .input(
      z.object({
        format: z.enum(['aco', 'ase']),
        swatches: z
          .array(
            z.object({
              name: z.string().max(200),
              r: z.number().int().min(0).max(255),
              g: z.number().int().min(0).max(255),
              b: z.number().int().min(0).max(255),
            }),
          )
          .min(1)
          .max(1024),
      }),
    )
    .query(({ input }) => ({
      name: `swatches.${input.format}`,
      dataBase64: Buffer.from(
        input.format === 'aco' ? encodeAco(input.swatches) : encodeAse(input.swatches),
      ).toString('base64'),
    })),
  importSwatches: protectedProcedure
    .input(z.object({ format: z.enum(['aco', 'ase']), dataBase64: z.string().max(8_000_000) }))
    .query(({ input }) => {
      const bytes = new Uint8Array(Buffer.from(input.dataBase64, 'base64'));
      try {
        return { swatches: input.format === 'aco' ? decodeAco(bytes) : decodeAse(bytes) };
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  exportCubeLut: protectedProcedure
    .input(
      z.object({
        grade: z.enum(['identity', 'warm', 'cool', 'mono', 'contrast']),
        size: z.number().int().min(2).max(64).optional(),
      }),
    )
    .query(({ input }) => ({
      name: `${input.grade}.cube`,
      text: serializeCubeLut(generateCubeLut(input.size ?? 17, input.grade)),
    })),
  applyCubeLut: protectedProcedure
    .input(z.object({ id: z.string(), text: z.string().max(16_000_000) }))
    .mutation(({ ctx, input }) =>
      mutate(
        ctx.session.user.id,
        input.id,
        async (doc) => {
          let lut: ReturnType<typeof parseCubeLut>;
          try {
            lut = parseCubeLut(input.text);
          } catch (e) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
          }
          doc.layers.push({
            id: crypto.randomUUID(),
            name: `LUT: ${lut.title}`,
            visible: true,
            opacity: 1,
            blendMode: 'normal',
            pngBase64: await lutLayerPng(doc, lut),
          });
          return doc;
        },
        'Apply colour lookup',
      ),
    ),
  clipboardPlan: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['copy', 'copy-merged', 'paste']),
        hasSelection: z.boolean().optional(),
      }),
    )
    .query(({ input }) => clipboardPlan(input.kind, input.hasSelection === true)),
  dropPlan: protectedProcedure
    .input(z.object({ fileNames: z.array(z.string().max(255)).max(64) }))
    .query(({ input }) => ({ plan: dropPlan(input.fileNames) })),
  copyLayerToDocument: protectedProcedure
    .input(z.object({ id: z.string(), layerId: z.string(), targetId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const source = await load(ctx.session.user.id, input.id);
      const layer = source.layers.find((l) => l.id === input.layerId);
      if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
      return mutate(
        ctx.session.user.id,
        input.targetId,
        (doc) => {
          doc.layers.push({ ...structuredClone(layer), id: crypto.randomUUID() });
          return doc;
        },
        'Copy layer from document',
      );
    }),

  // --- Slice 15: core engine, menus & shortcuts (§27/§28/§29) ---
  engineReport: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => engineReport(await load(ctx.session.user.id, input.id))),
  renderTile: protectedProcedure
    .input(z.object({ id: z.string(), tx: z.number().int().min(0), ty: z.number().int().min(0) }))
    .query(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      try {
        return await renderTile(doc, input.tx, input.ty);
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  dirtyTiles: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        width: z.number().min(1),
        height: z.number().min(1),
      }),
    )
    .query(async ({ ctx, input }) => dirtyTiles(await load(ctx.session.user.id, input.id), input)),
  renderMip: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        level: z.number().int().min(0).max(31).optional(),
        zoom: z.number().min(0.001).max(64).optional(),
      }),
    )
    .query(async ({ ctx, input }) => renderMip(await load(ctx.session.user.id, input.id), input)),
  documentChecksum: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => documentChecksum(await load(ctx.session.user.id, input.id))),
  journal: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    await load(ctx.session.user.id, input.id);
    return journalFor(input.id);
  }),
  recordJournal: protectedProcedure
    .input(z.object({ id: z.string(), operation: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const { checksum } = await documentChecksum(doc);
      return { entry: recordJournal(input.id, input.operation, checksum) };
    }),
  backgroundExport: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif']).default('png'),
        quality: z.number().int().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return { job: queueBackgroundExport(doc, input.format, input.quality ?? 90) };
    }),
  engineJobs: protectedProcedure
    .input(z.object({ id: z.string().optional() }).optional())
    .query(({ input }) => listJobs(input?.id)),
  cancelEngineJob: protectedProcedure
    .input(z.object({ jobId: z.string() }))
    .mutation(({ input }) => {
      const job = cancelJob(input.jobId);
      if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
      return { job };
    }),
  engineJobResult: protectedProcedure.input(z.object({ jobId: z.string() })).query(({ input }) => {
    const found = jobResult(input.jobId);
    if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
    return found;
  }),
  menuCatalogue: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(200).optional(),
          customisation: z
            .array(
              z.object({
                id: z.string().max(100),
                hidden: z.boolean().optional(),
                color: z.string().max(32).nullable().optional(),
              }),
            )
            .max(500)
            .optional(),
        })
        .optional(),
    )
    .query(({ input }) => ({
      summary: menuSummary(),
      menus: applyMenuCustomisation(input?.customisation ?? []),
      matches: input?.query ? searchMenus(input.query) : [],
    })),
  shortcutCatalogue: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(200).optional(),
          platform: z.enum(['mac', 'windows', 'linux']).optional(),
        })
        .optional(),
    )
    .query(({ input }) => {
      const platform = input?.platform ?? 'windows';
      return {
        shortcuts: searchShortcuts(input?.query ?? '').map((b) => ({
          ...b,
          displayKeys: shortcutForPlatform(b, platform),
        })),
        total: SHORTCUT_CATALOGUE.length,
        toolGroups: TOOL_GROUPS,
        conflicts: engineShortcutConflicts(),
      };
    }),
  validateShortcutSet: protectedProcedure
    .input(z.object({ overrides: z.record(z.string(), z.string().max(64)) }))
    .query(({ input }) => validateShortcutSet(input.overrides)),
  cycleTool: protectedProcedure
    .input(
      z.object({
        key: z.string().length(1),
        currentTool: z.string().max(64),
        backwards: z.boolean().optional(),
      }),
    )
    .query(({ input }) => ({ tool: cycleTool(input.key, input.currentTool, input.backwards) })),
  numberKeyPercent: protectedProcedure
    .input(z.object({ digits: z.string().max(2) }))
    .query(({ input }) => ({ percent: numberKeyPercent(input.digits) })),
  cycleBlendMode: protectedProcedure
    .input(
      z.object({ current: z.string().max(32), direction: z.union([z.literal(1), z.literal(-1)]) }),
    )
    .query(({ input }) => ({ blendMode: cycleBlendMode(input.current, input.direction) })),
  blendModeForLetter: protectedProcedure
    .input(z.object({ letter: z.string().length(1) }))
    .query(({ input }) => ({ blendMode: blendModeForLetter(input.letter) })),

  // --- Slice 16: options bar & dialogs (§30/§31) ---
  toolOptionsCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      tools: searchToolOptions(input?.query ?? ''),
      total: TOOL_OPTIONS_CATALOGUE.length,
    })),
};
