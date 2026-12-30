import { applySymbolismTool } from '@dockflow/plugin-vector/functions/illustrator/apply-symbolism-tool';
import { breakSymbolLink } from '@dockflow/plugin-vector/functions/illustrator/break-symbol-link';
import {
  applyBrush,
  createBrush,
  deleteUnusedBrushes,
  expandBrushStrokes,
} from '@dockflow/plugin-vector/functions/illustrator/brushes';
import { createSymbolFromSelection } from '@dockflow/plugin-vector/functions/illustrator/create-symbol-from-selection';
import { deleteUnusedSymbols } from '@dockflow/plugin-vector/functions/illustrator/delete-unused-symbols';
import { duplicateSymbol } from '@dockflow/plugin-vector/functions/illustrator/duplicate-symbol';
import { expandAppearance, expandSymbolInstance } from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { expandSymbolSet } from '@dockflow/plugin-vector/functions/illustrator/expand-symbol-set';
import { flattenTransparency } from '@dockflow/plugin-vector/functions/illustrator/flatten-transparency';
import { makeClippingMask } from '@dockflow/plugin-vector/functions/illustrator/make-clipping-mask';
import { makeOpacityMask } from '@dockflow/plugin-vector/functions/illustrator/make-opacity-mask';
import {
  BLEND_MODES,
  type BrushDef,
  normalizeDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { placeSymbolInstance } from '@dockflow/plugin-vector/functions/illustrator/place-symbol-instance';
import { redefineSymbol } from '@dockflow/plugin-vector/functions/illustrator/redefine-symbol';
import { releaseClippingMask } from '@dockflow/plugin-vector/functions/illustrator/release-clipping-mask';
import { releaseOpacityMask } from '@dockflow/plugin-vector/functions/illustrator/release-opacity-mask';
import { replaceSymbolInstances } from '@dockflow/plugin-vector/functions/illustrator/replace-symbol-instances';
import { setOpacityMaskOptions } from '@dockflow/plugin-vector/functions/illustrator/set-opacity-mask-options';
import { setTransparency } from '@dockflow/plugin-vector/functions/illustrator/set-transparency';
import { symbolInstanceCount } from '@dockflow/plugin-vector/functions/illustrator/symbol-instance-count';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { z } from 'zod';
import { documentInput, nameInput } from './illustrator-inputs';
import { protectedProcedure } from './procedure';
import { expandArtworkPlan } from '@dockflow/plugin-vector/functions/illustrator/expand-artwork';
import { applyRasterize, planRasterize } from '@dockflow/plugin-vector/functions/illustrator/rasterize-object';
import { unusedBrushIds } from '@dockflow/plugin-vector/functions/illustrator/unused-brush-ids';
/** Illustrator brush, symbol, mask and transparency procedures
 * (see illustrator.ts for the combined router). */
export const illustratorObjectProcedures = {
  /** Brushes (§11): create from artwork/scratch, apply/remove, expand. */
  createBrush: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        kind: z.enum(['calligraphic', 'scatter', 'art', 'pattern', 'bristle']),
        name: nameInput,
        sourceIds: z.array(z.string().max(200)).max(512).default([]),
      }),
    )
    .mutation(async ({ input }) => {
      const result = createBrush(
        normalizeDocument(input.document),
        input.kind,
        input.name,
        input.sourceIds,
      );
      return { document: result.document, brush: result.brush };
    }),
  applyBrush: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        brushId: z.string().max(200).nullable(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: applyBrush(normalizeDocument(input.document), input.ids, input.brushId),
    })),
  /** Edit a brush definition; every stroke using it re-renders live. */
  updateBrush: protectedProcedure
    .input(z.object({ document: documentInput, brush: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const brush = input.brush as unknown as BrushDef;
      return {
        document: {
          ...doc,
          brushes: doc.brushes.map((b) => (b.id === brush.id ? { ...b, ...brush } : b)),
        },
      };
    }),
  /** Select All Unused (§11): brush ids no artwork references. */
  unusedBrushIds: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      brushIds: unusedBrushIds(normalizeDocument(input.document)),
    })),
  deleteUnusedBrushes: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      document: deleteUnusedBrushes(normalizeDocument(input.document)),
    })),
  expandBrushStrokes: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: expandBrushStrokes(normalizeDocument(input.document), input.ids),
    })),
  /** Symbols (§12): create/place/break/replace/redefine/symbolism. */
  createSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        name: nameInput,
        kind: z.enum(['static', 'dynamic']).default('dynamic'),
      }),
    )
    .mutation(async ({ input }) => {
      const result = createSymbolFromSelection(
        normalizeDocument(input.document),
        input.ids,
        input.name,
        input.kind,
      );
      return { document: result.document, symbol: result.symbol, instanceId: result.instanceId };
    }),
  placeSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        symbolId: z.string().max(200),
        x: z.number(),
        y: z.number(),
      }),
    )
    .mutation(async ({ input }) => {
      const result = placeSymbolInstance(normalizeDocument(input.document), input.symbolId, {
        x: input.x,
        y: input.y,
      });
      return { document: result.document, instanceId: result.instanceId };
    }),
  breakSymbolLink: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: breakSymbolLink(normalizeDocument(input.document), input.ids, expandSymbolInstance),
    })),
  replaceSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        symbolId: z.string().max(200),
      }),
    )
    .mutation(async ({ input }) => ({
      document: replaceSymbolInstances(
        normalizeDocument(input.document),
        input.ids,
        input.symbolId,
      ),
    })),
  redefineSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        symbolId: z.string().max(200),
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: redefineSymbol(normalizeDocument(input.document), input.symbolId, input.ids),
    })),
  duplicateSymbol: protectedProcedure
    .input(z.object({ document: documentInput, symbolId: z.string().max(200) }))
    .mutation(async ({ input }) => ({
      document: duplicateSymbol(normalizeDocument(input.document), input.symbolId),
    })),
  deleteUnusedSymbols: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      document: deleteUnusedSymbols(normalizeDocument(input.document)),
    })),
  symbolInstanceCount: protectedProcedure
    .input(z.object({ document: documentInput, symbolId: z.string().max(200) }))
    .mutation(async ({ input }) => ({
      count: symbolInstanceCount(normalizeDocument(input.document), input.symbolId),
    })),
  symbolism: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        tool: z.enum([
          'sprayer',
          'shifter',
          'scruncher',
          'sizer',
          'spinner',
          'stainer',
          'screener',
          'styler',
        ]),
        x: z.number(),
        y: z.number(),
        diameter: z.number().min(1).max(10000).default(120),
        intensity: z.number().min(0).max(100).default(50),
        density: z.number().min(0).max(100).default(50),
        symbolId: z.string().max(200).optional(),
        color: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const result = applySymbolismTool(
        normalizeDocument(input.document),
        input.tool,
        { x: input.x, y: input.y },
        omitUndefined({
          diameter: input.diameter,
          intensity: input.intensity,
          density: input.density,
          symbolId: input.symbolId,
          color: input.color,
        }),
      );
      return { document: result.document, setId: result.setId ?? null };
    }),
  expandSymbolSet: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: expandSymbolSet(normalizeDocument(input.document), input.ids),
    })),
  /** Masks + transparency (§16). */
  makeClippingMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(2).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: makeClippingMask(normalizeDocument(input.document), input.ids),
    })),
  releaseClippingMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: releaseClippingMask(normalizeDocument(input.document), input.ids),
    })),
  makeOpacityMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(2).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: makeOpacityMask(normalizeDocument(input.document), input.ids),
    })),
  releaseOpacityMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: releaseOpacityMask(normalizeDocument(input.document), input.ids),
    })),
  setOpacityMaskOptions: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        id: z.string().max(200),
        clip: z.boolean().optional(),
        invert: z.boolean().optional(),
        linked: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: setOpacityMaskOptions(
        normalizeDocument(input.document),
        input.id,
        omitUndefined({
          clip: input.clip,
          invert: input.invert,
          linked: input.linked,
        }),
      ),
    })),
  setTransparency: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        opacity: z.number().min(0).max(1).optional(),
        blendMode: z.enum(BLEND_MODES as [string, ...string[]]).optional(),
        isolateBlending: z.boolean().optional(),
        knockoutGroup: z.boolean().optional(),
        knockout: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: setTransparency(
        normalizeDocument(input.document),
        input.ids,
        omitUndefined({
          opacity: input.opacity,
          blendMode: input.blendMode as never,
          isolateBlending: input.isolateBlending,
          knockoutGroup: input.knockoutGroup,
          knockout: input.knockout,
        }),
      ),
    })),
  expandAppearance: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: expandAppearance(normalizeDocument(input.document), input.ids),
    })),
  /** Expand pattern/brush/symbol/live effect to editable paths (§6):
   * preview shares the apply validation pass; apply is all-or-nothing. */
  expandArtworkPreview: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        pattern: z.boolean().optional(),
        brush: z.boolean().optional(),
        symbol: z.boolean().optional(),
        liveEffect: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const { document: _document, ...preview } = expandArtworkPlan(
        normalizeDocument(input.document),
        input.ids,
        omitUndefined({
          pattern: input.pattern,
          brush: input.brush,
          symbol: input.symbol,
          liveEffect: input.liveEffect,
        }),
      );
      return preview;
    }),
  /** Rasterize object command (§6/§17): plan, then apply rendered pixels. */
  rasterizePlan: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        resolutionPpi: z.number(),
        colorModel: z.enum(['rgb', 'cmyk', 'grayscale', 'bitmap']),
        background: z.enum(['transparent', 'white', 'black']),
        antiAlias: z.enum(['none', 'art', 'type']),
        paddingPt: z.number().optional(),
        createClippingMask: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) =>
      planRasterize(normalizeDocument(input.document), input.ids, {
        resolutionPpi: input.resolutionPpi,
        colorModel: input.colorModel,
        background: input.background,
        antiAlias: input.antiAlias,
        paddingPt: input.paddingPt,
        createClippingMask: input.createClippingMask,
      }),
    ),
  rasterizeApply: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        resolutionPpi: z.number(),
        colorModel: z.enum(['rgb', 'cmyk', 'grayscale', 'bitmap']),
        background: z.enum(['transparent', 'white', 'black']),
        antiAlias: z.enum(['none', 'art', 'type']),
        paddingPt: z.number().optional(),
        createClippingMask: z.boolean().optional(),
        renderedSrc: z.string().max(64_000_000).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      applyRasterize(
        normalizeDocument(input.document),
        input.ids,
        {
          resolutionPpi: input.resolutionPpi,
          colorModel: input.colorModel,
          background: input.background,
          antiAlias: input.antiAlias,
          paddingPt: input.paddingPt,
          createClippingMask: input.createClippingMask,
        },
        input.renderedSrc,
      ),
    ),
};
