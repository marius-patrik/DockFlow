import {
  adjustmentsSummary,
  searchAdjustmentsCases,
} from '@dockflow/plugin-image/functions/image-adjustments';
import { colourSummary, searchColourCases } from '@dockflow/plugin-image/functions/image-colour';
import {
  detailSummary,
  PROOF_PRESETS,
  searchDetailCases,
} from '@dockflow/plugin-image/functions/image-detail';
import { edgeSummary, searchEdgeCases } from '@dockflow/plugin-image/functions/image-edge-states';
import {
  interactiveSummary,
  searchInteractiveCases,
} from '@dockflow/plugin-image/functions/image-interactive';
import {
  LAYER_BLEND_MODES,
  layersSummary,
  searchLayersCases,
} from '@dockflow/plugin-image/functions/image-layers';
import {
  metadataSummary,
  searchMetadataCases,
} from '@dockflow/plugin-image/functions/image-metadata';
import {
  paintingSummary,
  type SymmetryMode,
  searchPaintingCases,
} from '@dockflow/plugin-image/functions/image-painting';
import {
  prepressSummary,
  searchPrepressCases,
} from '@dockflow/plugin-image/functions/image-prepress';
import { retouchSummary, searchRetouchCases } from '@dockflow/plugin-image/functions/image-retouch';
import {
  searchSelectionCases,
  selectionSummary,
} from '@dockflow/plugin-image/functions/image-selection';
import {
  searchTransformCases,
  transformSummary,
  WARP_PRESETS,
  type WarpPreset,
} from '@dockflow/plugin-image/functions/image-transform';
import {
  searchTypeShapeCases,
  typeShapeSummary,
} from '@dockflow/plugin-image/functions/image-typeshape';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  adjustmentsPreview,
  adjustmentsProbe,
  adjustmentsReport,
  type PreviewAdjustment,
  verifyAdjustments,
} from '../image-adjustments-verify';
import {
  colourProbe,
  colourReport,
  exportWithProfile,
  parseProfileFile,
  verifyColour,
} from '../image-colour';
import { importImage } from '../image-core';
import {
  detailProbe,
  detailProofPreview,
  detailReport,
  exportColourTable,
  importColourTable,
  parseSvgPasteReport,
  shapeExport,
  verifyDetail,
} from '../image-detail';
import {
  conflictPlanForDocs,
  edgeProbe,
  healthReport,
  recoverOpen,
  verifyEdgeStates,
} from '../image-edge-states';
import {
  embedProfileInFile,
  loadColourPolicy,
  saveColourPolicy,
  stripProfileFromFile,
} from '../image-icc';
import { importFromUrl, placeIntoDocument, videoFramesToLayers } from '../image-import';
import {
  interactiveProbe,
  interactiveReport,
  mixerStroke,
  verifyInteractive,
} from '../image-interactive';
import { blendPreview, layersProbe, layersReport, verifyLayers } from '../image-layers';
import {
  exportWithMetadata,
  metadataProbe,
  metadataReport,
  parseMetadataFile,
  verifyMetadata,
} from '../image-metadata';
import {
  paintingPreview,
  paintingProbe,
  paintingReport,
  verifyPainting,
} from '../image-painting-verify';
import {
  exportPdfX,
  halftonePlate,
  prepressProbe,
  prepressReport,
  trapPreview,
  validatePdfBytes,
  verifyPrepress,
} from '../image-prepress';
import { retouchProbe, retouchReport, verifyRetouch } from '../image-retouch-verify';
import {
  rangeReport,
  refineSelection,
  selectionProbe,
  selectionReport,
  verifySelection,
} from '../image-selection';
import { transformProbe, transformReport, verifyTransform, warpPreview } from '../image-transform';
import {
  typeShapePreview,
  typeShapeProbe,
  typeShapeReport,
  verifyTypeShape,
} from '../image-typeshape-verify';
import { protectedProcedure } from '../procedure';
import { b64, idInput, load, mutate, store } from './shared';

export const imageProceduresPart10 = {
  importImageFromUrl: protectedProcedure
    .input(
      z.object({
        id: z.string().optional(),
        url: z.string().min(1).max(4000),
        linked: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const { name, buffer } = await importFromUrl(input.url);
        if (!input.id) return store(ctx.session.user.id, await importImage(name, buffer));
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await placeIntoDocument(doc, {
              name,
              buffer,
              linked: input.linked,
              sourceRef: input.url,
              profile: { policy: await loadColourPolicy(ctx.session.user.id) },
            });
            return doc;
          },
          'Import from URL',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  videoFramesToLayers: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(200),
        dataBase64: b64,
        fps: z.number().min(0.1).max(60).optional(),
        count: z.number().int().min(1).max(200).optional(),
        start: z.number().min(0).max(86400).optional(),
        end: z.number().min(0).max(86400).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await mutate(
          ctx.session.user.id,
          input.id,
          async (doc) => {
            await videoFramesToLayers(doc, input.name, Buffer.from(input.dataBase64, 'base64'), {
              fps: input.fps,
              count: input.count,
              start: input.start,
              end: input.end,
            });
            return doc;
          },
          'Video Frames to Layers',
        );
      } catch (e) {
        if (e instanceof TRPCError) throw e;
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  // --- Slice 24: error, empty & edge states (§39) ---
  edgeCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchEdgeCases(input?.query ?? ''),
      summary: edgeSummary(),
    })),
  verifyEdgeStates: protectedProcedure.query(() => verifyEdgeStates()),
  edgeProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await edgeProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  documentHealth: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return healthReport(doc);
  }),
  recoverOpen: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) => {
      const result = await recoverOpen(input.name, Buffer.from(input.dataBase64, 'base64'));
      return {
        diagnosis: result.diagnosis,
        salvaged: result.salvaged,
        doc: result.doc ? await store(ctx.session.user.id, result.doc) : null,
      };
    }),
  conflictPlan: protectedProcedure
    .input(z.object({ id: z.string().max(64), otherId: z.string().max(64) }))
    .query(async ({ ctx, input }) => {
      const local = await load(ctx.session.user.id, input.id);
      const remote = await load(ctx.session.user.id, input.otherId);
      return conflictPlanForDocs(local, remote);
    }),
  // --- Slice 25: print & prepress verification (§40) ---
  prepressCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchPrepressCases(input?.query ?? ''),
      summary: prepressSummary(),
    })),
  verifyPrepress: protectedProcedure.query(() => verifyPrepress()),
  prepressProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await prepressProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  prepressReport: protectedProcedure
    .input(idInput.extend({ inkLimitPct: z.number().min(100).max(400).optional() }))
    .query(async ({ ctx, input }) =>
      prepressReport(await load(ctx.session.user.id, input.id), {
        inkLimitPct: input.inkLimitPct,
      }),
    ),
  halftonePlate: protectedProcedure
    .input(
      idInput.extend({
        channel: z.string().max(100).optional(),
        frequencyLpi: z.number().min(20).max(400).optional(),
        angleDeg: z.number().min(0).max(180).optional(),
        shape: z.enum(['round', 'diamond', 'square', 'ellipse', 'line']).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      try {
        return await halftonePlate(await load(ctx.session.user.id, input.id), input);
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  trapPreview: protectedProcedure
    .input(idInput.extend({ widthPt: z.number().min(0).max(5).optional() }))
    .query(async ({ ctx, input }) =>
      trapPreview(await load(ctx.session.user.id, input.id), input.widthPt ?? 0.25),
    ),
  exportPdfX: protectedProcedure
    .input(
      idInput.extend({
        outputIntent: z.string().max(100).optional(),
        iccProfileBase64: b64.optional(),
        marks: z.boolean().optional(),
        spotPlatePages: z.boolean().optional(),
        bleedMm: z.number().min(0).max(25).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      exportPdfX(await load(ctx.session.user.id, input.id), input),
    ),
  validatePdf: protectedProcedure
    .input(z.object({ dataBase64: b64 }))
    .query(({ input }) => validatePdfBytes(Buffer.from(input.dataBase64, 'base64'))),
  // --- Slice 26: additional detail verification (§41) ---
  detailCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchDetailCases(input?.query ?? ''),
      summary: detailSummary(),
      proofPresets: PROOF_PRESETS,
    })),
  verifyDetail: protectedProcedure.query(() => verifyDetail()),
  detailProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await detailProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  detailReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => detailReport(await load(ctx.session.user.id, input.id))),
  detailProofPreview: protectedProcedure
    .input(
      idInput.extend({
        preset: z.enum([
          'working-cmyk',
          'legacy-macintosh-rgb',
          'legacy-windows-rgb',
          'monitor-rgb',
          'internet-srgb',
          'protanopia',
          'deuteranopia',
          'tritanopia',
          'achromatopsia',
        ]),
      }),
    )
    .query(async ({ ctx, input }) =>
      detailProofPreview(await load(ctx.session.user.id, input.id), input.preset),
    ),
  exportColourTable: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => exportColourTable(await load(ctx.session.user.id, input.id))),
  importColourTable: protectedProcedure.input(z.object({ dataBase64: b64 })).query(({ input }) => {
    try {
      return importColourTable(input.dataBase64);
    } catch (e) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
    }
  }),
  shapeExport: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['rect', 'rounded-rect', 'ellipse', 'polygon', 'star', 'line', 'path']),
        x: z.number(),
        y: z.number(),
        width: z.number().min(0).max(100000),
        height: z.number().min(0).max(100000),
        cornerRadius: z.number().min(0).optional(),
        sides: z.number().int().min(3).max(64).optional(),
        starRatio: z.number().min(0).max(1).optional(),
        fill: z.string().max(64).optional(),
        stroke: z.string().max(64).optional(),
        strokeWidth: z.number().min(0).max(200).optional(),
        dash: z.array(z.number().min(0)).max(16).optional(),
        pathData: z.string().max(100000).optional(),
      }),
    )
    .query(({ input }) => shapeExport(input)),
  parseSvgPaste: protectedProcedure
    .input(z.object({ svg: z.string().max(2 * 1024 * 1024) }))
    .query(({ input }) => parseSvgPasteReport(input.svg)),
  // --- Slice 27: interactive surfaces & session verification (§42) ---
  interactiveCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchInteractiveCases(input?.query ?? ''),
      summary: interactiveSummary(),
    })),
  verifyInteractive: protectedProcedure.query(() => verifyInteractive()),
  interactiveProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return interactiveProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  interactiveReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => interactiveReport(await load(ctx.session.user.id, input.id))),
  mixerStroke: protectedProcedure
    .input(
      idInput.extend({
        wet: z.number().min(0).max(1).optional(),
        mix: z.number().min(0).max(1).optional(),
        flow: z.number().min(0).max(1).optional(),
        load: z.number().min(0).max(1).optional(),
      }),
    )
    .query(async ({ ctx, input }) =>
      mixerStroke(await load(ctx.session.user.id, input.id), {
        wet: input.wet ?? 0.5,
        mix: input.mix ?? 0.5,
        flow: input.flow ?? 0.8,
        load: input.load ?? 0.8,
      }),
    ),
  // --- Slice 28: metadata & File Info verification (§43) ---
  metadataCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchMetadataCases(input?.query ?? ''),
      summary: metadataSummary(),
    })),
  verifyMetadata: protectedProcedure.query(() => verifyMetadata()),
  metadataProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(async ({ input }) => {
      try {
        return await metadataProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  metadataReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => metadataReport(await load(ctx.session.user.id, input.id))),
  exportWithMetadata: protectedProcedure
    .input(
      idInput.extend({
        format: z.enum(['jpeg', 'png']),
        policy: z.enum(['none', 'copyright', 'contact', 'all']),
      }),
    )
    .query(async ({ ctx, input }) =>
      exportWithMetadata(await load(ctx.session.user.id, input.id), input.format, input.policy),
    ),
  parseMetadata: protectedProcedure
    .input(z.object({ base64: z.string().max(32 * 1024 * 1024) }))
    .query(({ input }) => parseMetadataFile(input.base64)),
  // --- Slice 29: colour management & ICC verification (§44) ---
  colourCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchColourCases(input?.query ?? ''),
      summary: colourSummary(),
    })),
  verifyColour: protectedProcedure.query(() => verifyColour()),
  colourProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return colourProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  colourReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) =>
      colourReport(
        await load(ctx.session.user.id, input.id),
        await loadColourPolicy(ctx.session.user.id),
      ),
    ),
  colourPolicy: protectedProcedure.query(async ({ ctx }) => loadColourPolicy(ctx.session.user.id)),
  saveColourPolicy: protectedProcedure
    .input(
      z.object({
        policy: z.object({
          rgb: z.enum(['use-embedded', 'convert', 'assign', 'discard', 'ask']).optional(),
          cmyk: z.enum(['use-embedded', 'convert', 'assign', 'discard', 'ask']).optional(),
          gray: z.enum(['use-embedded', 'convert', 'assign', 'discard', 'ask']).optional(),
          askOnMismatch: z.boolean().optional(),
          askOnMissing: z.boolean().optional(),
          exceptions: z
            .record(
              z.string().max(200),
              z.enum(['use-embedded', 'convert', 'assign', 'discard', 'ask']),
            )
            .optional(),
        }),
      }),
    )
    .mutation(async ({ ctx, input }) => saveColourPolicy(ctx.session.user.id, input.policy)),
  embedProfileInFile: protectedProcedure
    .input(
      z.object({
        dataBase64: z.string().max(64_000_000),
        space: z.enum([
          'srgb',
          'adobe-rgb',
          'prophoto',
          'display-p3',
          'dockflow-custom-rgb',
          'dockflow-cmyk-coated',
          'dockflow-cmyk-uncoated',
          'dockflow-cmyk-newsprint',
          'dockflow-cmyk-custom',
          'dockflow-gray-gamma',
          'dockflow-gray-dotgain',
        ]),
        options: z
          .object({
            intent: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
            lutType: z.enum(['mft2', 'mAB']).optional(),
            platform: z.string().length(4).optional(),
            dotGain: z.number().min(0).max(0.5).optional(),
            inkLimit: z.number().min(1).max(4).optional(),
            gcr: z.number().min(0).max(1).optional(),
            gamma: z.number().min(0.5).max(3.5).optional(),
            gridPoints: z.number().int().min(2).max(33).optional(),
            primaries: z
              .tuple([
                z.tuple([z.number().gt(0).lt(1), z.number().gt(0).lt(1)]),
                z.tuple([z.number().gt(0).lt(1), z.number().gt(0).lt(1)]),
                z.tuple([z.number().gt(0).lt(1), z.number().gt(0).lt(1)]),
              ])
              .optional(),
            white: z.tuple([z.number().gt(0).lt(1), z.number().gt(0).lt(1)]).optional(),
            inkColours: z
              .object({
                cyan: z
                  .tuple([
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                  ])
                  .optional(),
                magenta: z
                  .tuple([
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                  ])
                  .optional(),
                yellow: z
                  .tuple([
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                  ])
                  .optional(),
                black: z
                  .tuple([
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                    z.number().min(0).max(255),
                  ])
                  .optional(),
              })
              .optional(),
            separation: z.enum(['gcr', 'ucr']).optional(),
            ucr: z.number().min(0).max(1).optional(),
            blackGeneration: z.number().min(0).max(1).optional(),
            uca: z.number().min(0).max(1).optional(),
            spotInkColour: z
              .tuple([
                z.number().min(0).max(255),
                z.number().min(0).max(255),
                z.number().min(0).max(255),
              ])
              .optional(),
            spotDotGain: z.number().min(0).max(0.5).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        return await embedProfileInFile(
          Buffer.from(input.dataBase64, 'base64'),
          input.space,
          input.options ?? {},
        );
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  stripProfileFromFile: protectedProcedure
    .input(z.object({ dataBase64: z.string().max(64_000_000) }))
    .mutation(async ({ input }) => {
      try {
        return await stripProfileFromFile(Buffer.from(input.dataBase64, 'base64'));
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  exportWithProfile: protectedProcedure
    .input(
      idInput.extend({
        format: z.enum(['jpeg', 'png', 'psd', 'psb', 'tiff', 'webp', 'avif', 'jxl']),
        space: z.enum([
          'srgb',
          'adobe-rgb',
          'prophoto',
          'display-p3',
          'dockflow-custom-rgb',
          'dockflow-cmyk-coated',
          'dockflow-cmyk-uncoated',
          'dockflow-cmyk-newsprint',
          'dockflow-cmyk-custom',
          'dockflow-gray-gamma',
          'dockflow-gray-dotgain',
        ]),
      }),
    )
    .query(async ({ ctx, input }) => {
      try {
        return await exportWithProfile(
          await load(ctx.session.user.id, input.id),
          input.format,
          input.space,
        );
      } catch (e) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: (e as Error).message });
      }
    }),
  parseProfile: protectedProcedure
    .input(z.object({ base64: z.string().max(32 * 1024 * 1024) }))
    .query(({ input }) => parseProfileFile(input.base64)),
  // --- Slice 30: selection & masking verification (§45) ---
  selectionCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchSelectionCases(input?.query ?? ''),
      summary: selectionSummary(),
    })),
  verifySelection: protectedProcedure.query(() => verifySelection()),
  selectionProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return selectionProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  selectionReport: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { ...selectionReport(doc), ranges: await rangeReport(doc) };
  }),
  refineSelection: protectedProcedure
    .input(
      idInput.extend({
        radius: z.number().min(0).max(250),
        smartRadius: z.boolean(),
        contrast: z.number().min(0).max(1),
        shiftEdge: z.number().min(-100).max(100),
        feather: z.number().min(0).max(250),
      }),
    )
    .query(async ({ ctx, input }) =>
      refineSelection(await load(ctx.session.user.id, input.id), input),
    ),
  // --- Slice 31: layers & compositing verification (§46) ---
  layersCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchLayersCases(input?.query ?? ''),
      summary: layersSummary(),
    })),
  verifyLayers: protectedProcedure.query(() => verifyLayers()),
  layersProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return layersProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  layersReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => layersReport(await load(ctx.session.user.id, input.id))),
  blendPreview: protectedProcedure
    .input(
      idInput.extend({
        mode: z.enum(LAYER_BLEND_MODES as [string, ...string[]]),
        opacity: z.number().min(0).max(1),
        color: z.object({
          r: z.number().min(0).max(255),
          g: z.number().min(0).max(255),
          b: z.number().min(0).max(255),
        }),
      }),
    )
    .query(async ({ ctx, input }) =>
      blendPreview(await load(ctx.session.user.id, input.id), {
        mode: input.mode as (typeof LAYER_BLEND_MODES)[number],
        opacity: input.opacity,
        color: input.color,
      }),
    ),
  // --- Slice 32: transform & warp verification (§47) ---
  transformCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchTransformCases(input?.query ?? ''),
      summary: transformSummary(),
    })),
  verifyTransform: protectedProcedure.query(() => verifyTransform()),
  transformProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return transformProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  transformReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => transformReport(await load(ctx.session.user.id, input.id))),
  warpPreview: protectedProcedure
    .input(
      idInput.extend({
        preset: z.enum(WARP_PRESETS as unknown as [string, ...string[]]),
        bend: z.number().min(-1).max(1),
      }),
    )
    .query(async ({ ctx, input }) =>
      warpPreview(await load(ctx.session.user.id, input.id), {
        preset: input.preset as WarpPreset,
        bend: input.bend,
      }),
    ),
  // --- Slice 33: type & shape verification (§48) ---
  typeShapeCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchTypeShapeCases(input?.query ?? ''),
      summary: typeShapeSummary(),
    })),
  verifyTypeShape: protectedProcedure.query(() => verifyTypeShape()),
  typeShapeProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return typeShapeProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  typeShapeReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => typeShapeReport(await load(ctx.session.user.id, input.id))),
  typeShapePreview: protectedProcedure
    .input(
      idInput.extend({
        shape: z.enum(['rounded-rect', 'ellipse', 'star', 'polygon']),
        warp: z.enum(['arc', 'bulge', 'wave', 'twist', 'none']),
        bend: z.number().min(-100).max(100),
      }),
    )
    .query(async ({ ctx, input }) =>
      typeShapePreview(await load(ctx.session.user.id, input.id), {
        shape: input.shape,
        warp: input.warp,
        bend: input.bend,
      }),
    ),
  // --- Slice 34: painting & brush verification (§49) ---
  paintingCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchPaintingCases(input?.query ?? ''),
      summary: paintingSummary(),
    })),
  verifyPainting: protectedProcedure.query(() => verifyPainting()),
  paintingProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return paintingProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  paintingReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => paintingReport(await load(ctx.session.user.id, input.id))),
  paintingPreview: protectedProcedure
    .input(
      idInput.extend({
        symmetry: z.enum([
          'vertical',
          'horizontal',
          'dual-axis',
          'diagonal',
          'parallel',
          'radial',
          'circle',
          'mandala',
          'spiral',
          'wavy',
        ]),
        hardness: z.number().min(0).max(1),
        size: z.number().min(4).max(200),
      }),
    )
    .query(async ({ ctx, input }) =>
      paintingPreview(await load(ctx.session.user.id, input.id), {
        symmetry: input.symmetry as SymmetryMode,
        hardness: input.hardness,
        size: input.size,
      }),
    ),
  // --- Slice 35: adjustments & tone verification (§50) ---
  adjustmentsCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchAdjustmentsCases(input?.query ?? ''),
      summary: adjustmentsSummary(),
    })),
  verifyAdjustments: protectedProcedure.query(() => verifyAdjustments()),
  adjustmentsProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return adjustmentsProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  adjustmentsReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => adjustmentsReport(await load(ctx.session.user.id, input.id))),
  adjustmentsPreview: protectedProcedure
    .input(
      idInput.extend({
        adjustment: z.enum([
          'levels',
          'curves',
          'hue-saturation',
          'vibrance',
          'black-white',
          'colour-balance',
          'invert',
          'posterize',
        ]),
        amount: z.number().min(-100).max(100),
      }),
    )
    .query(async ({ ctx, input }) =>
      adjustmentsPreview(await load(ctx.session.user.id, input.id), {
        adjustment: input.adjustment as PreviewAdjustment,
        amount: input.amount,
      }),
    ),
  // --- Slice 36: retouching & repair verification (§51) ---
  retouchCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(200).optional() }).optional())
    .query(({ input }) => ({
      cases: searchRetouchCases(input?.query ?? ''),
      summary: retouchSummary(),
    })),
  verifyRetouch: protectedProcedure.query(() => verifyRetouch()),
  retouchProbe: protectedProcedure
    .input(z.object({ id: z.string().max(100) }))
    .query(({ input }) => {
      try {
        return retouchProbe(input.id);
      } catch (e) {
        throw new TRPCError({ code: 'NOT_FOUND', message: (e as Error).message });
      }
    }),
  retouchReport: protectedProcedure
    .input(idInput)
    .query(async ({ ctx, input }) => retouchReport(await load(ctx.session.user.id, input.id))),
};
