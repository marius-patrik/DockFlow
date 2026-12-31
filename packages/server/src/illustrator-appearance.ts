import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { allGraphicStyles } from '@dockflow/plugin-vector/functions/illustrator/all-graphic-styles';
import { appearanceRows } from '@dockflow/plugin-vector/functions/illustrator/appearance-rows';
import { GRAPHIC_STYLE_LIBRARIES } from '@dockflow/plugin-vector/functions/illustrator/appearance-stack';
import { appearanceTarget } from '@dockflow/plugin-vector/functions/illustrator/appearance-target';
import { applyGraphicStyleToNodes } from '@dockflow/plugin-vector/functions/illustrator/apply-graphic-style-to-nodes';
import { breakGraphicStyleLink } from '@dockflow/plugin-vector/functions/illustrator/break-graphic-style-link';
import { copyAppearanceRowToNode } from '@dockflow/plugin-vector/functions/illustrator/copy-appearance-row-to-node';
import { copyAppearanceToNode } from '@dockflow/plugin-vector/functions/illustrator/copy-appearance-to-node';
import { createGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/create-graphic-style';
import { deleteGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/delete-graphic-style';
import { documentDefaultAppearance } from '@dockflow/plugin-vector/functions/illustrator/document-default-appearance';
import { duplicateAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/duplicate-appearance-row';
import { duplicateGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/duplicate-graphic-style';
import { exportGraphicStyleLibrary } from '@dockflow/plugin-vector/functions/illustrator/export-graphic-style-library';
import { filterGraphicStyles } from '@dockflow/plugin-vector/functions/illustrator/filter-graphic-styles';
import { importGraphicStyleLibrary } from '@dockflow/plugin-vector/functions/illustrator/import-graphic-style-library';
import {
  type Appearance,
  normalizeAppearance,
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/move-appearance-row';
import { openGraphicStyleLibrary } from '@dockflow/plugin-vector/functions/illustrator/open-graphic-style-library';
import { redefineGraphicStyle } from '@dockflow/plugin-vector/functions/illustrator/redefine-graphic-style';
import { removeAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/remove-appearance-row';
import { reorderAppearanceRow } from '@dockflow/plugin-vector/functions/illustrator/reorder-appearance-row';
import { setAppearanceTarget } from '@dockflow/plugin-vector/functions/illustrator/set-appearance-target';
import { setDefaultAppearance } from '@dockflow/plugin-vector/functions/illustrator/set-default-appearance';
import { setGraphicStyleOptions } from '@dockflow/plugin-vector/functions/illustrator/set-graphic-style-options';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-20 procedures (parity §7 appearance panel +
 * graphic styles): unified stack rows, object/group/layer targets,
 * graphic-style lifecycle + libraries, default appearance —
 * server-side over the shared pure engine, auto-projected as MCP
 * tools so agents get exactly the panel's operations.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const targetKind = z.enum(['object', 'group', 'layer']);

function targetOrThrow(
  document: VectorDocument,
  nodeId: string | null,
  kind: 'object' | 'group' | 'layer',
) {
  const target = appearanceTarget(document, nodeId, kind);
  if (!target) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: kind === 'group' ? 'Selection is not in a group' : 'No appearance target',
    });
  }
  return target;
}

export const illustratorAppearanceProcedures = {
  /** Unified appearance rows (items/effects/opacity) for a target. */
  appearanceRows: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id.nullable(),
        target: targetKind.default('object'),
      }),
    )
    .query(({ input }) => {
      const target = targetOrThrow(doc(input), input.nodeId, input.target);
      return {
        target: { kind: target.kind, id: target.id, label: target.label },
        rows: appearanceRows(target.appearance),
      };
    }),
  /** Reorder/move/duplicate/remove a stack row on a target. */
  appearanceRowOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id.nullable(),
        target: targetKind.default('object'),
        rowId: id,
        op: z.enum(['reorder', 'move-up', 'move-down', 'duplicate', 'remove']),
        toIndex: z.number().int().min(0).max(512).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      const target = targetOrThrow(document, input.nodeId, input.target);
      const appearance: Appearance =
        input.op === 'reorder'
          ? reorderAppearanceRow(target.appearance, input.rowId, input.toIndex ?? 0)
          : input.op === 'move-up'
            ? moveAppearanceRow(target.appearance, input.rowId, -1)
            : input.op === 'move-down'
              ? moveAppearanceRow(target.appearance, input.rowId, 1)
              : input.op === 'duplicate'
                ? duplicateAppearanceRow(target.appearance, input.rowId)
                : removeAppearanceRow(target.appearance, input.rowId);
      return { document: setAppearanceTarget(document, target, appearance) };
    }),
  /** Copy a row (or the whole appearance when rowId absent) node → node. */
  appearanceCopy: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        sourceNodeId: id,
        targetNodeId: id,
        rowId: id.optional(),
      }),
    )
    .mutation(({ input }) => ({
      document: input.rowId
        ? copyAppearanceRowToNode(doc(input), input.sourceNodeId, input.rowId, input.targetNodeId)
        : copyAppearanceToNode(doc(input), input.sourceNodeId, input.targetNodeId),
    })),
  /** Read or write a target's whole appearance. */
  appearanceTarget: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id.nullable(),
        target: targetKind.default('object'),
        appearance: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      const target = targetOrThrow(document, input.nodeId, input.target);
      if (!input.appearance) {
        return {
          target: { kind: target.kind, id: target.id, label: target.label },
          appearance: target.appearance,
        };
      }
      return {
        document: setAppearanceTarget(document, target, normalizeAppearance(input.appearance)),
      };
    }),
  /** Graphic-style lifecycle: create/redefine/duplicate/delete/options/apply. */
  graphicStyleOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum([
          'create',
          'redefine',
          'duplicate',
          'delete',
          'options',
          'break-link',
          'apply',
          'list',
        ]),
        styleId: id.optional(),
        nodeId: id.optional(),
        nodeIds: z.array(id).max(512).optional(),
        name: z.string().trim().min(1).max(200).optional(),
        applyScope: z.enum(['replace', 'add']).optional(),
        mode: z.enum(['replace', 'add']).optional(),
        query: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      const needStyle = () => {
        if (!input.styleId)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'styleId required' });
        return input.styleId;
      };
      const needNode = () => {
        if (!input.nodeId) throw new TRPCError({ code: 'BAD_REQUEST', message: 'nodeId required' });
        return input.nodeId;
      };
      switch (input.op) {
        case 'list':
          return { styles: filterGraphicStyles(allGraphicStyles(document), input.query ?? '') };
        case 'create':
          return { document: createGraphicStyle(document, needNode(), input.name) };
        case 'redefine':
          return { document: redefineGraphicStyle(document, needStyle(), needNode()) };
        case 'duplicate':
          return { document: duplicateGraphicStyle(document, needStyle()) };
        case 'delete':
          return { document: deleteGraphicStyle(document, needStyle()) };
        case 'options':
          return {
            document: setGraphicStyleOptions(
              document,
              needStyle(),
              omitUndefined({ name: input.name, applyScope: input.applyScope }),
            ),
          };
        case 'break-link':
          return { document: breakGraphicStyleLink(document, needNode()) };
        case 'apply':
          return {
            document: applyGraphicStyleToNodes(
              document,
              needStyle(),
              input.nodeIds ?? (input.nodeId ? [input.nodeId] : []),
              input.mode,
            ),
          };
      }
    }),
  /** Built-in library sets + export/import of style libraries as JSON. */
  graphicStyleLibrary: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['list-builtin', 'open-builtin', 'export', 'import']),
        name: z.string().trim().min(1).max(200).optional(),
        json: z
          .string()
          .max(2 * 1024 * 1024)
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      switch (input.op) {
        case 'list-builtin':
          return {
            libraries: GRAPHIC_STYLE_LIBRARIES.map((library) => ({
              name: library.name,
              styles: library.styles.map((style) => style.name),
            })),
          };
        case 'open-builtin':
          if (!input.name) throw new TRPCError({ code: 'BAD_REQUEST', message: 'name required' });
          return { document: openGraphicStyleLibrary(document, input.name) };
        case 'export':
          return { json: exportGraphicStyleLibrary(document, input.name) };
        case 'import':
          if (!input.json) throw new TRPCError({ code: 'BAD_REQUEST', message: 'json required' });
          try {
            return { document: importGraphicStyleLibrary(document, input.json) };
          } catch (error) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: error instanceof Error ? error.message : 'Import failed',
            });
          }
      }
    }),
  /** Default appearance for new art: get / set from node / reset. */
  defaultAppearance: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['get', 'set-from-node', 'reset']),
        nodeId: id.optional(),
      }),
    )
    .mutation(({ input }) => {
      const document = doc(input);
      if (input.op === 'get') return { appearance: documentDefaultAppearance(document) };
      if (input.op === 'reset') return { document: setDefaultAppearance(document, null) };
      const target = targetOrThrow(document, input.nodeId ?? null, 'object');
      return { document: setDefaultAppearance(document, target.appearance) };
    }),
};
