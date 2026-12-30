import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { alignNodeToPixelGrid } from '@dockflow/plugin-vector/functions/illustrator/align-node-to-pixel-grid';
import { applyPerspectivePreset } from '@dockflow/plugin-vector/functions/illustrator/apply-perspective-preset';
import { definePerspectiveGrid } from '@dockflow/plugin-vector/functions/illustrator/define-perspective-grid';
import { deletePerspectivePreset } from '@dockflow/plugin-vector/functions/illustrator/delete-perspective-preset';
import { gridLines } from '@dockflow/plugin-vector/functions/illustrator/grid-lines';
import { guidesFromSelection } from '@dockflow/plugin-vector/functions/illustrator/guides-from-selection';
import { infoReadout } from '@dockflow/plugin-vector/functions/illustrator/info-readout';
import {
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveInPlane } from '@dockflow/plugin-vector/functions/illustrator/move-in-plane';
import { movePerspectiveHandle } from '@dockflow/plugin-vector/functions/illustrator/move-perspective-handle';
import { previewStatus } from '@dockflow/plugin-vector/functions/illustrator/preview-status';
import { releaseGuides } from '@dockflow/plugin-vector/functions/illustrator/release-guides';
import { resolveContextMenu } from '@dockflow/plugin-vector/functions/illustrator/resolve-context-menu';
import { rulerOrigin } from '@dockflow/plugin-vector/functions/illustrator/ruler-origin';
import { rulerTicks } from '@dockflow/plugin-vector/functions/illustrator/ruler-ticks';
import { savePerspectivePreset } from '@dockflow/plugin-vector/functions/illustrator/save-perspective-preset';
import { validateContextMenuConfig } from '@dockflow/plugin-vector/functions/illustrator/validate-context-menu-config';
import { VIEW_CATALOGUE } from '@dockflow/plugin-vector/functions/illustrator/view-system';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-28 procedures (parity §18 View), auto-MCP. */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const num = z.number().finite();
const vec = z.object({ x: num, y: num });

export const illustratorViewProcedures = {
  viewCatalogue: protectedProcedure.query(async () => ({
    entries: VIEW_CATALOGUE,
  })),
  viewInfo: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        cursor: vec.nullable().optional(),
        selectedIds: z.array(id).max(500).optional(),
        viewport: z.object({ width: num, height: num }).optional(),
        scale: num.optional(),
        webgpuAvailable: z.boolean().optional(),
      }),
    )
    .query(async ({ input }) => {
      const document = doc(input);
      const board =
        document.artboards.find((b) => b.id === document.activeArtboardId) ?? document.artboards[0];
      const origin = rulerOrigin(document);
      const scale = input.scale ?? 1;
      return {
        info: infoReadout(document, input.cursor ?? null, input.selectedIds ?? []),
        preview: previewStatus(document.viewPrefs.previewMode, input.webgpuAvailable ?? false),
        rulerOrigin: origin,
        rulerTicksX: board
          ? rulerTicks(
              board.x,
              board.x + board.width,
              document.viewPrefs.rulerUnit,
              origin.x,
              scale,
            )
          : [],
        rulerTicksY: board
          ? rulerTicks(
              board.y,
              board.y + board.height,
              document.viewPrefs.rulerUnit,
              origin.y,
              scale,
            )
          : [],
        gridLines: board
          ? gridLines(board, document.viewPrefs.gridSpacing, document.viewPrefs.gridSubdivisions)
          : [],
        perspectivePresets: (document.perspectivePresets ?? []).map((p) => ({
          id: p.id,
          name: p.name,
        })),
      };
    }),
  viewOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum([
          'make-guides',
          'release-guides',
          'clear-guides',
          'pixel-align',
          'perspective-define',
          'perspective-preset-save',
          'perspective-preset-apply',
          'perspective-preset-delete',
          'perspective-handle',
          'perspective-move-in-plane',
        ]),
        nodeIds: z.array(id).max(500).optional(),
        name: z.string().max(200).optional(),
        presetId: id.optional(),
        handle: z.enum(['left', 'right', 'vertical', 'horizon']).optional(),
        to: vec.optional(),
        du: num.optional(),
        dv: num.optional(),
        scaleFactor: num.optional(),
        patch: z
          .object({
            visible: z.boolean().optional(),
            type: z.enum(['one-point', 'two-point', 'three-point']).optional(),
            horizonY: num.optional(),
            spacing: num.optional(),
            scale: num.optional(),
            viewingAngle: num.optional(),
            viewingDistance: num.optional(),
            color: z.string().max(64).optional(),
            opacity: num.optional(),
            activePlane: z.enum(['left', 'right', 'horizontal']).optional(),
            locked: z.boolean().optional(),
            lockStationPoint: z.boolean().optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const nodeIds = input.nodeIds ?? [];
      switch (input.op) {
        case 'make-guides': {
          const guides = guidesFromSelection(document, nodeIds);
          return {
            document: { ...document, guides: [...document.guides, ...guides] },
            count: guides.length,
          };
        }
        case 'release-guides': {
          const next = releaseGuides(document);
          return { document: next, count: document.guides.length - next.guides.length };
        }
        case 'clear-guides':
          return {
            document: document.viewPrefs.guidesLocked ? document : { ...document, guides: [] },
            count: document.viewPrefs.guidesLocked ? 0 : document.guides.length,
          };
        case 'pixel-align':
          return {
            document: {
              ...document,
              nodes: document.nodes.map((n) =>
                nodeIds.includes(n.id) ? alignNodeToPixelGrid(n) : n,
              ),
            },
            count: nodeIds.length,
          };
        case 'perspective-define':
          return {
            document: {
              ...document,
              perspective: definePerspectiveGrid(
                document.perspective,
                omitUndefined(input.patch ?? {}),
              ),
            },
            count: 1,
          };
        case 'perspective-preset-save': {
          const next = savePerspectivePreset(document, input.name ?? 'Perspective preset');
          return { document: next, count: next.perspectivePresets?.length ?? 0 };
        }
        case 'perspective-preset-apply':
          return {
            document: applyPerspectivePreset(document, input.presetId ?? ''),
            count: 1,
          };
        case 'perspective-preset-delete':
          return {
            document: deletePerspectivePreset(document, input.presetId ?? ''),
            count: 1,
          };
        case 'perspective-handle':
          return {
            document: {
              ...document,
              perspective: movePerspectiveHandle(
                document.perspective,
                input.handle ?? 'horizon',
                input.to ?? { x: 0, y: document.perspective.horizonY },
              ),
            },
            count: 1,
          };
        case 'perspective-move-in-plane': {
          const board = document.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
          return {
            document: {
              ...document,
              nodes: document.nodes.map((n) =>
                nodeIds.includes(n.id)
                  ? moveInPlane(
                      n,
                      document.perspective,
                      document.perspective.activePlane,
                      board,
                      input.du ?? 0,
                      input.dv ?? 0,
                      input.scaleFactor ?? 1,
                    )
                  : n,
              ),
            },
            count: nodeIds.length,
          };
        }
      }
    }),
  contextMenu: protectedProcedure
    .input(
      z.object({
        target: z.enum([
          'object',
          'group',
          'layer',
          'artboard',
          'canvas',
          'text',
          'placed-image',
          'guide',
        ]),
        selectionCount: z.number().int().min(0).max(100000),
        locked: z.boolean().optional(),
        hidden: z.boolean().optional(),
        hasClipboard: z.boolean().optional(),
        config: z
          .object({
            hidden: z.array(id).max(200).optional(),
            order: z.array(id).max(200).optional(),
            separatorsAfter: z.array(id).max(200).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      ...resolveContextMenu(
        input.target,
        {
          selectionCount: input.selectionCount,
          locked: input.locked,
          hidden: input.hidden,
          hasClipboard: input.hasClipboard,
        },
        input.config ?? {},
      ),
      configIssues: validateContextMenuConfig(input.target, input.config ?? {}),
    })),
};
