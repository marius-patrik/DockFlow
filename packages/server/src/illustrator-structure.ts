import { activeArtboard } from '@dockflow/plugin-vector/functions/illustrator/active-artboard';
import { allArtboardPresets } from '@dockflow/plugin-vector/functions/illustrator/all-artboard-presets';
import { applyLayerComp } from '@dockflow/plugin-vector/functions/illustrator/apply-layer-comp';
import { arrangeNode } from '@dockflow/plugin-vector/functions/illustrator/arrange-node';
import {
  arrangeAvailability,
  arrangeSelection,
} from '@dockflow/plugin-vector/functions/illustrator/arrange-selection';
import { artboardGuides } from '@dockflow/plugin-vector/functions/illustrator/artboard-guides';
import {
  applyArtboardResize,
  artboardResizeHandles,
  artboardResizeReadout,
} from '@dockflow/plugin-vector/functions/illustrator/artboard-resize';
import { captureLayerComp } from '@dockflow/plugin-vector/functions/illustrator/capture-layer-comp';
import { collectInNewLayer } from '@dockflow/plugin-vector/functions/illustrator/collect-in-new-layer';
import { convertRectangleToArtboard } from '@dockflow/plugin-vector/functions/illustrator/convert-rectangle-to-artboard';
import { createArtboard } from '@dockflow/plugin-vector/functions/illustrator/create-artboard';
import { createLayer } from '@dockflow/plugin-vector/functions/illustrator/create-layer';
import { deleteArtboard } from '@dockflow/plugin-vector/functions/illustrator/delete-artboard';
import { deleteLayer } from '@dockflow/plugin-vector/functions/illustrator/delete-layer';
import { duplicateArtboard } from '@dockflow/plugin-vector/functions/illustrator/duplicate-artboard';
import { duplicateLayer } from '@dockflow/plugin-vector/functions/illustrator/duplicate-layer';
import { fitArtboardToArtwork } from '@dockflow/plugin-vector/functions/illustrator/fit-artboard-to-artwork';
import { flattenArtwork } from '@dockflow/plugin-vector/functions/illustrator/flatten-artwork';
import { groupNodes } from '@dockflow/plugin-vector/functions/illustrator/group-nodes';
import { isolateLayerVisibility } from '@dockflow/plugin-vector/functions/illustrator/isolate-layer-visibility';
import { layerTargetState } from '@dockflow/plugin-vector/functions/illustrator/layer-target-state';
import { layerTree } from '@dockflow/plugin-vector/functions/illustrator/layer-tree';
import { lockAllAbove } from '@dockflow/plugin-vector/functions/illustrator/lock-all-above';
import { lockOtherLayers } from '@dockflow/plugin-vector/functions/illustrator/lock-other-layers';
import { mergeLayers } from '@dockflow/plugin-vector/functions/illustrator/merge-layers';
import {
  normalizeDocument,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveArtboard } from '@dockflow/plugin-vector/functions/illustrator/move-artboard';
import { navigateArtboard } from '@dockflow/plugin-vector/functions/illustrator/navigate-artboard';
import { parseArtboardRange } from '@dockflow/plugin-vector/functions/illustrator/parse-artboard-range';
import { pasteNodes } from '@dockflow/plugin-vector/functions/illustrator/paste-nodes';
import { pasteOnAllArtboards } from '@dockflow/plugin-vector/functions/illustrator/paste-on-all-artboards';
import { rearrangeArtboards } from '@dockflow/plugin-vector/functions/illustrator/rearrange-artboards';
import { releaseArtboardsToRectangles } from '@dockflow/plugin-vector/functions/illustrator/release-artboards-to-rectangles';
import { releaseToLayers } from '@dockflow/plugin-vector/functions/illustrator/release-to-layers';
import { reorderArtboard } from '@dockflow/plugin-vector/functions/illustrator/reorder-artboard';
import { searchLayers } from '@dockflow/plugin-vector/functions/illustrator/search-layers';
import { sendToLayer } from '@dockflow/plugin-vector/functions/illustrator/send-to-layer';
import { ungroupNode } from '@dockflow/plugin-vector/functions/illustrator/ungroup-node';
import { updateArtboard } from '@dockflow/plugin-vector/functions/illustrator/update-artboard';
import { updateLayer } from '@dockflow/plugin-vector/functions/illustrator/update-layer';
import { visibleArtboards } from '@dockflow/plugin-vector/functions/illustrator/visible-artboards';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-10 procedures (parity §2 artboards, §13 layers):
 * every structure transform runs server-side over the shared pure
 * engine and auto-projects as an MCP tool (dockflow_illustrator_*).
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const ids = z.array(id).max(10000);
const rect = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const illustratorStructureProcedures = {
  /** Artboard list, presets, active board, range resolution, guides. */
  artboards: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        range: z.string().max(500).optional(),
        view: rect.optional(),
      }),
    )
    .query(({ input }) => {
      const document = doc(input);
      return {
        artboards: document.artboards,
        activeArtboardId: document.activeArtboardId,
        presets: allArtboardPresets(document),
        rangeIndices: parseArtboardRange(input.range ?? 'all', document.artboards.length),
        visibleIds: input.view
          ? visibleArtboards(document, input.view).map((b) => b.id)
          : document.artboards.map((b) => b.id),
        guides: artboardGuides(document, activeArtboard(document)),
      };
    }),
  createArtboard: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        rect: rect.optional(),
        preset: z.string().max(100).optional(),
        name: z.string().max(200).optional(),
        savePreset: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      let document = createArtboard(doc(input), input);
      if (input.savePreset && input.rect) {
        document = {
          ...document,
          artboardPresets: [
            ...document.artboardPresets,
            {
              id: `preset-${document.artboardPresets.length + 1}`,
              name: input.name ?? 'Custom preset',
              width: Math.abs(input.rect.width),
              height: Math.abs(input.rect.height),
            },
          ],
        };
      }
      return { document };
    }),
  duplicateArtboard: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        artboardId: id,
        copyArtwork: z.boolean().default(true),
        offset: z.object({ x: z.number(), y: z.number() }).optional(),
      }),
    )
    .mutation(({ input }) => ({
      document: duplicateArtboard(doc(input), input.artboardId, input),
    })),
  deleteArtboard: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        artboardId: id,
        deleteArtwork: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => ({
      document: deleteArtboard(doc(input), input.artboardId, input),
    })),
  updateArtboard: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        artboardId: id,
        patch: z
          .object({
            name: z.string().max(200).optional(),
            x: z.number().optional(),
            y: z.number().optional(),
            width: z.number().min(1).max(100000).optional(),
            height: z.number().min(1).max(100000).optional(),
            showCenterMark: z.boolean().optional(),
            showCrossHairs: z.boolean().optional(),
            videoSafeAreas: z.boolean().optional(),
            fadeOutside: z.boolean().optional(),
            bleed: z.number().min(0).max(2000).optional(),
            slug: z.number().min(0).max(2000).optional(),
            referencePoint: z.number().int().min(0).max(8).optional(),
            constrainProportions: z.boolean().optional(),
          })
          .strict(),
      }),
    )
    .mutation(({ input }) => ({
      document: updateArtboard(doc(input), input.artboardId, input.patch),
    })),
  moveArtboard: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        artboardId: id,
        dx: z.number(),
        dy: z.number(),
        moveArtwork: z.boolean().default(true),
      }),
    )
    .mutation(({ input }) => ({
      document: moveArtboard(doc(input), input.artboardId, input.dx, input.dy, input.moveArtwork),
    })),
  reorderArtboard: protectedProcedure
    .input(z.object({ document: documentInput, artboardId: id, toIndex: z.number().int() }))
    .mutation(({ input }) => ({
      document: reorderArtboard(doc(input), input.artboardId, input.toIndex),
    })),
  rearrangeArtboards: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        layout: z.enum(['row', 'column']).default('row'),
        columns: z.number().int().min(1).max(100).optional(),
        spacing: z.number().min(0).max(10000).default(40),
        moveArtwork: z.boolean().default(true),
      }),
    )
    .mutation(({ input }) => ({ document: rearrangeArtboards(doc(input), input) })),
  fitArtboard: protectedProcedure
    .input(z.object({ document: documentInput, artboardId: id, nodeIds: ids.optional() }))
    .mutation(({ input }) => ({
      document: fitArtboardToArtwork(doc(input), input.artboardId, input.nodeIds),
    })),
  /** Resize-handle drag (§2): handles + live readout for the resized board. */
  resizeArtboard: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        artboardId: id,
        handle: z.enum(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']),
        point: z.object({ x: z.number(), y: z.number() }),
        constrainProportions: z.boolean().default(false),
        fromCentre: z.boolean().default(false),
        snap: z.number().min(0).max(10000).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = applyArtboardResize(
        doc(input),
        input.artboardId,
        input.handle,
        input.point,
        {
          constrainProportions: input.constrainProportions,
          fromCentre: input.fromCentre,
          snap: input.snap,
        },
      );
      const board = document.artboards.find((b) => b.id === input.artboardId);
      return {
        document,
        handles: board ? artboardResizeHandles(board) : [],
        readout: board ? artboardResizeReadout(board) : null,
      };
    }),
  convertRectangleToArtboard: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: id }))
    .mutation(({ input }) => ({
      document: convertRectangleToArtboard(doc(input), input.nodeId),
    })),
  releaseArtboards: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(({ input }) => ({ document: releaseArtboardsToRectangles(doc(input)) })),
  navigateArtboard: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        direction: z.enum(['first', 'prev', 'next', 'last']),
      }),
    )
    .mutation(({ input }) => ({ document: navigateArtboard(doc(input), input.direction) })),
  pasteOnAllArtboards: protectedProcedure
    .input(z.object({ document: documentInput, nodeIds: ids }))
    .mutation(({ input }) => ({
      document: pasteOnAllArtboards(doc(input), input.nodeIds),
    })),
  /** Layer tree with counts, target state and search/filter. */
  layers: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        selectedIds: ids.default([]),
        query: z.string().max(200).default(''),
        kind: z.string().max(50).optional(),
      }),
    )
    .query(({ input }) => {
      const document = doc(input);
      return {
        tree: layerTree(document, input.selectedIds),
        activeLayerId: document.activeLayerId,
        target: layerTargetState(document, document.activeLayerId),
        matches: searchLayers(document, input.query, input.kind).map((row) => row.layer.id),
        comps: document.layerComps,
        pasteRemembersLayers: document.pasteRemembersLayers,
      };
    }),
  createLayer: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        name: z.string().max(200).optional(),
        parentId: id.optional(),
        template: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => ({ document: createLayer(doc(input), input) })),
  updateLayer: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        layerId: id,
        patch: z
          .object({
            name: z.string().max(200).optional(),
            color: z.string().max(50).optional(),
            visible: z.boolean().optional(),
            locked: z.boolean().optional(),
            template: z.boolean().optional(),
            print: z.boolean().optional(),
            dimImages: z.number().min(0).max(100).optional(),
            preview: z.boolean().optional(),
            outline: z.boolean().optional(),
          })
          .strict(),
      }),
    )
    .mutation(({ input }) => ({
      document: updateLayer(doc(input), input.layerId, input.patch),
    })),
  duplicateLayer: protectedProcedure
    .input(z.object({ document: documentInput, layerId: id }))
    .mutation(({ input }) => ({ document: duplicateLayer(doc(input), input.layerId) })),
  deleteLayer: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        layerId: id,
        deleteArtwork: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => ({
      document: deleteLayer(doc(input), input.layerId, input),
    })),
  mergeLayers: protectedProcedure
    .input(z.object({ document: documentInput, layerIds: ids.optional() }))
    .mutation(({ input }) => {
      const document = doc(input);
      return {
        document: input.layerIds?.length
          ? mergeLayers(document, input.layerIds)
          : flattenArtwork(document),
      };
    }),
  isolateLayer: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        layerId: id,
        mode: z.enum(['visibility', 'lock-others']),
      }),
    )
    .mutation(({ input }) => ({
      document:
        input.mode === 'visibility'
          ? isolateLayerVisibility(doc(input), input.layerId)
          : lockOtherLayers(doc(input), input.layerId),
    })),
  releaseToLayers: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        layerId: id,
        mode: z.enum(['sequence', 'build']).default('sequence'),
      }),
    )
    .mutation(({ input }) => ({
      document: releaseToLayers(doc(input), input.layerId, input.mode),
    })),
  collectInNewLayer: protectedProcedure
    .input(z.object({ document: documentInput, nodeIds: ids }))
    .mutation(({ input }) => ({
      document: collectInNewLayer(doc(input), input.nodeIds),
    })),
  sendToLayer: protectedProcedure
    .input(z.object({ document: documentInput, nodeIds: ids, layerId: id }))
    .mutation(({ input }) => ({
      document: sendToLayer(doc(input), input.nodeIds, input.layerId),
    })),
  arrangeNode: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        direction: z.enum(['front', 'forward', 'backward', 'back']),
      }),
    )
    .mutation(({ input }) => ({
      document: arrangeNode(doc(input), input.nodeId, input.direction),
    })),
  arrangeNodes: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: ids,
        direction: z.enum(['front', 'forward', 'backward', 'back']),
      }),
    )
    .mutation(({ input }) => arrangeSelection(doc(input), input.nodeIds, input.direction)),
  arrangeAvailability: protectedProcedure
    .input(z.object({ document: documentInput, nodeIds: ids }))
    .query(({ input }) => arrangeAvailability(doc(input), input.nodeIds)),
  groupNodes: protectedProcedure
    .input(z.object({ document: documentInput, nodeIds: ids }))
    .mutation(({ input }) => ({ document: groupNodes(doc(input), input.nodeIds) })),
  ungroupNode: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: id }))
    .mutation(({ input }) => ({ document: ungroupNode(doc(input), input.nodeId) })),
  lockAllAbove: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: id }))
    .mutation(({ input }) => ({ document: lockAllAbove(doc(input), input.nodeId) })),
  layerComp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        action: z.enum(['capture', 'apply', 'delete']),
        name: z.string().max(200).default('Comp'),
        compId: id.optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      if (input.action === 'capture') return { document: captureLayerComp(document, input.name) };
      if (input.action === 'apply' && input.compId)
        return { document: applyLayerComp(document, input.compId) };
      return {
        document: {
          ...document,
          layerComps: document.layerComps.filter((c) => c.id !== input.compId),
        },
      };
    }),
  pasteNodes: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodes: z.array(jsonObjectWithinBytes(4 * 1024 * 1024)).max(1000),
        sourceLayers: z
          .array(jsonObjectWithinBytes(64 * 1024))
          .max(500)
          .default([]),
      }),
    )
    .mutation(({ input }) =>
      pasteNodes(doc(input), input.nodes as unknown as VectorNode[], input.sourceLayers as never),
    ),
};
