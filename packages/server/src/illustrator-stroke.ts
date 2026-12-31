import { dashRuns } from '@dockflow/plugin-vector/functions/illustrator/dash-runs';
import { flattenSubpath } from '@dockflow/plugin-vector/functions/illustrator/flatten-subpath';
import {
  nodeSubpaths,
  normalizeDocument,
  type StrokeStyle,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { outlineStrokeFull } from '@dockflow/plugin-vector/functions/illustrator/outline-stroke-full';
import { strokePreviewBounds } from '@dockflow/plugin-vector/functions/illustrator/stroke-preview-bounds';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Vector slice-23 procedures (parity §9 stroke): dash alignment probe,
 * preview bounds and full outline expansion over the shared pure engine,
 * auto-projected as MCP tools. */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);

function strokeOf(document: VectorDocument, nodeId: string): StrokeStyle {
  const node = document.nodes.find((n) => n.id === nodeId);
  const item = node?.appearance.items.find((i) => i.kind === 'stroke' && i.stroke);
  if (!node || !item?.stroke) {
    throw new TRPCError({ code: 'NOT_FOUND', message: `No stroke on node ${nodeId}` });
  }
  return item.stroke;
}

export const illustratorStrokeProcedures = {
  /** Dash runs + preview bounds for a node's stroke (alignment honoured). */
  strokeProbe: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: id }))
    .query(({ input }) => {
      const document = doc(input);
      const node = document.nodes.find((n) => n.id === input.nodeId);
      if (!node) throw new TRPCError({ code: 'NOT_FOUND', message: `No node ${input.nodeId}` });
      const style = strokeOf(document, input.nodeId);
      const subpaths = nodeSubpaths(node);
      return {
        dashAlign: style.dashAlign ?? 'none',
        runs: subpaths.flatMap((sub) => dashRuns(flattenSubpath(sub), sub.closed, style)),
        previewBounds: strokePreviewBounds(subpaths, style),
      };
    }),
  /** Outline stroke fully: dashes, arrowheads, variable width, align. */
  outlineStrokeFull: protectedProcedure
    .input(z.object({ document: documentInput, nodeIds: z.array(id).min(1).max(512) }))
    .mutation(({ input }) => {
      const document = doc(input);
      const outlines = input.nodeIds.flatMap((nodeId) => {
        const node = document.nodes.find((n) => n.id === nodeId);
        if (!node) return [];
        return outlineStrokeFull(nodeSubpaths(node), strokeOf(document, nodeId)).map((subpath) => ({
          nodeId,
          subpath,
        }));
      });
      return { outlines };
    }),
};
