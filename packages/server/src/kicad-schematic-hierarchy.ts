/**
 * KiCad schematic hierarchy procedures (slice 29): sheet tree, sheet
 * placement/properties, sheet pins, label synchronisation, intersheet
 * references, project nets/issues and per-instance annotation over the
 * shared pure engine. Spread into the kicad router as
 * `kicad.schematicHierarchy.*`, auto-MCP.
 */

import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { parseSchematic } from '@dockflow/plugin-pcb/functions/schematic';
import {
  addSheet,
  addSheetPin,
  annotateInstances,
  compileProjectNets,
  createSheetFromSelection,
  hierarchyIssues,
  importSheet,
  intersheetRefs,
  netHighlightAcrossSheets,
  removeSheet,
  removeSheetPin,
  renameHierarchicalLabel,
  renameSheetPin,
  reorderSheetPins,
  sheetTree,
  syncSheetPins,
  updateSheet,
} from '@dockflow/plugin-pcb/functions/schematic-hierarchy';
import { z } from 'zod';
import { schematicInput, schematicText, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});
const shape = z.enum(['input', 'output', 'bidirectional', 'tri_state', 'passive']);

export const kicadSchematicHierarchyRouter = t.router({
  tree: protectedProcedure
    .input(z.object({ schematic: schematicInput, search: z.string().max(200).default('') }))
    .query(({ input }) => ({ tree: sheetTree(toSchematic(input.schematic), input.search) })),
  addSheet: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        name: z.string().min(1).max(200),
        file: z.string().max(300).optional(),
        x: z.number().optional(),
        y: z.number().optional(),
        width: z.number().min(0).max(10000).optional(),
        height: z.number().min(0).max(10000).optional(),
        page: z.string().max(20).optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = addSheet(toSchematic(input.schematic), input);
      return { schematic: strip(result.schematic), sheet: result.sheet };
    }),
  updateSheet: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        sheetUuid: z.string().max(64),
        patch: z.object({
          name: z.string().max(200).optional(),
          file: z.string().max(300).optional(),
          x: z.number().optional(),
          y: z.number().optional(),
          width: z.number().min(0).max(10000).optional(),
          height: z.number().min(0).max(10000).optional(),
          page: z.string().max(20).optional(),
          fields: z
            .array(
              z.object({
                name: z.string().min(1).max(80),
                value: z.string().max(2000),
                visible: z.boolean(),
              }),
            )
            .max(128)
            .optional(),
        }),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        updateSheet(toSchematic(input.schematic), input.sheetUuid, omitUndefined(input.patch)),
      ),
    })),
  removeSheet: protectedProcedure
    .input(z.object({ schematic: schematicInput, sheetUuid: z.string().max(64) }))
    .mutation(({ input }) => ({
      schematic: strip(removeSheet(toSchematic(input.schematic), input.sheetUuid)),
    })),
  createFromSelection: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        symbolUuids: z.array(z.string().max(64)).min(1).max(10000),
        name: z.string().min(1).max(200),
      }),
    )
    .mutation(({ input }) => {
      const result = createSheetFromSelection(
        toSchematic(input.schematic),
        input.symbolUuids,
        input.name,
      );
      return { schematic: strip(result.schematic), sheet: result.sheet, moved: result.moved };
    }),
  importSheet: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        text: schematicText,
        name: z.string().min(1).max(200),
        file: z.string().max(300).optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = importSheet(
        toSchematic(input.schematic),
        parseSchematic(input.text),
        input.name,
        input.file,
      );
      return { schematic: strip(result.schematic), sheet: result.sheet };
    }),
  addPin: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        sheetUuid: z.string().max(64),
        name: z.string().min(1).max(200),
        shape: shape.optional(),
        side: z.enum(['left', 'right']).optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = addSheetPin(
        toSchematic(input.schematic),
        input.sheetUuid,
        omitUndefined(input),
      );
      return { schematic: strip(result.schematic), pin: result.pin };
    }),
  renamePin: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        sheetUuid: z.string().max(64),
        pinUuid: z.string().max(64),
        name: z.string().min(1).max(200),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        renameSheetPin(toSchematic(input.schematic), input.sheetUuid, input.pinUuid, input.name),
      ),
    })),
  removePin: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        sheetUuid: z.string().max(64),
        pinUuid: z.string().max(64),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        removeSheetPin(toSchematic(input.schematic), input.sheetUuid, input.pinUuid),
      ),
    })),
  reorderPins: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        sheetUuid: z.string().max(64),
        pinUuids: z.array(z.string().max(64)).max(1024),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        reorderSheetPins(toSchematic(input.schematic), input.sheetUuid, input.pinUuids),
      ),
    })),
  syncPins: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        sheetUuid: z.string().max(64),
        pruneOrphans: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const result = syncSheetPins(
        toSchematic(input.schematic),
        input.sheetUuid,
        input.pruneOrphans,
      );
      return { schematic: strip(result.schematic), added: result.added, removed: result.removed };
    }),
  renameLabel: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        file: z.string().max(300),
        labelUuid: z.string().max(64),
        name: z.string().min(1).max(200),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        renameHierarchicalLabel(
          toSchematic(input.schematic),
          input.file,
          input.labelUuid,
          input.name,
        ),
      ),
    })),
  intersheetRefs: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => ({ refs: intersheetRefs(toSchematic(input.schematic)) })),
  projectNets: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => ({ nets: compileProjectNets(toSchematic(input.schematic)) })),
  issues: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => ({ issues: hierarchyIssues(toSchematic(input.schematic)) })),
  annotateInstances: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .mutation(({ input }) => ({
      schematic: strip(annotateInstances(toSchematic(input.schematic))),
    })),
  netHighlight: protectedProcedure
    .input(z.object({ schematic: schematicInput, netName: z.string().min(1).max(200) }))
    .query(({ input }) => ({
      locations: netHighlightAcrossSheets(toSchematic(input.schematic), input.netName),
    })),
});
