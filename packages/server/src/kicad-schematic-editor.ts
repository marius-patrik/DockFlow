/**
 * KiCad schematic editor procedures (slice 26): box selection, find /
 * replace, block operations, inspector, net highlight and view fitting
 * over the shared pure engine. Spread into the kicad router as
 * `kicad.schematicEditor.*`, auto-MCP.
 */

import {
  alignSelection,
  applyInspectorEdit,
  boxSelect,
  copySelection,
  deleteSelection,
  distributeSelection,
  findInSchematic,
  inspectItem,
  mirrorSelection,
  moveSelection,
  netHighlight,
  normalizeSelectionFilter,
  replaceFieldValues,
  rotateSelection,
  schematicBounds,
  schematicItems,
  zoomPreset,
} from '@dockflow/plugin-pcb/functions/schematic-editor';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const uuids = z.array(z.string().max(64)).max(10000);
const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});

export const kicadSchematicEditorRouter = t.router({
  items: protectedProcedure.input(z.object({ schematic: schematicInput })).query(({ input }) => {
    const schematic = toSchematic(input.schematic);
    return { items: schematicItems(schematic), bounds: schematicBounds(schematic) };
  }),
  boxSelect: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        rect: z.object({
          minX: z.number(),
          minY: z.number(),
          maxX: z.number(),
          maxY: z.number(),
        }),
        mode: z.enum(['contain', 'intersect']).default('contain'),
        filter: z.array(z.string().max(20)).max(5).default([]),
      }),
    )
    .query(({ input }) => ({
      uuids: boxSelect(
        toSchematic(input.schematic),
        input.rect,
        input.mode,
        normalizeSelectionFilter(input.filter),
      ),
    })),
  find: protectedProcedure
    .input(z.object({ schematic: schematicInput, query: z.string().max(200) }))
    .query(({ input }) => ({ hits: findInSchematic(toSchematic(input.schematic), input.query) })),
  replaceFields: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        field: z.string().min(1).max(80),
        find: z.string().max(500),
        replace: z.string().max(2000),
        regex: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const result = replaceFieldValues(toSchematic(input.schematic), input);
      return {
        schematic: strip(result.schematic),
        count: result.count,
        changedUuids: result.changedUuids,
      };
    }),
  block: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuids,
        operation: z.enum([
          'move',
          'rotate',
          'mirrorX',
          'mirrorY',
          'copy',
          'duplicate',
          'delete',
          'alignLeft',
          'alignCentreX',
          'alignRight',
          'alignTop',
          'alignCentreY',
          'alignBottom',
          'distributeHorizontal',
          'distributeVertical',
        ]),
        dx: z.number().default(5.08),
        dy: z.number().default(5.08),
        keepAnnotation: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const schematic = toSchematic(input.schematic);
      const ids = input.uuids;
      switch (input.operation) {
        case 'move':
          return {
            schematic: strip(moveSelection(schematic, ids, input.dx, input.dy)),
            newUuids: [] as string[],
          };
        case 'rotate':
          return { schematic: strip(rotateSelection(schematic, ids)), newUuids: [] as string[] };
        case 'mirrorX':
          return {
            schematic: strip(mirrorSelection(schematic, ids, 'x')),
            newUuids: [] as string[],
          };
        case 'mirrorY':
          return {
            schematic: strip(mirrorSelection(schematic, ids, 'y')),
            newUuids: [] as string[],
          };
        case 'copy':
        case 'duplicate': {
          const result = copySelection(schematic, ids, {
            dx: input.dx,
            dy: input.dy,
            keepAnnotation: input.keepAnnotation,
          });
          return { schematic: strip(result.schematic), newUuids: result.newUuids };
        }
        case 'delete':
          return { schematic: strip(deleteSelection(schematic, ids)), newUuids: [] as string[] };
        case 'distributeHorizontal':
          return {
            schematic: strip(distributeSelection(schematic, ids, 'horizontal')),
            newUuids: [] as string[],
          };
        case 'distributeVertical':
          return {
            schematic: strip(distributeSelection(schematic, ids, 'vertical')),
            newUuids: [] as string[],
          };
        default: {
          const mode = input.operation.replace('align', '');
          const alignMode = (mode[0]?.toLowerCase() + mode.slice(1)) as Parameters<
            typeof alignSelection
          >[2];
          return {
            schematic: strip(alignSelection(schematic, ids, alignMode)),
            newUuids: [] as string[],
          };
        }
      }
    }),
  inspect: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuid: z.string().max(64) }))
    .query(({ input }) => ({ rows: inspectItem(toSchematic(input.schematic), input.uuid) })),
  applyEdit: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        key: z.string().min(1).max(100),
        value: z.string().max(2000),
      }),
    )
    .mutation(({ input }) => {
      const result = applyInspectorEdit(
        toSchematic(input.schematic),
        input.uuid,
        input.key,
        input.value,
      );
      return {
        schematic: strip(result.schematic),
        applied: result.applied,
        message: result.message,
      };
    }),
  netHighlight: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        x: z.number().optional(),
        y: z.number().optional(),
        netName: z.string().max(200).optional(),
      }),
    )
    .query(({ input }) => {
      const schematic = toSchematic(input.schematic);
      return input.netName
        ? netHighlight(schematic, { netName: input.netName })
        : netHighlight(schematic, { x: input.x ?? 0, y: input.y ?? 0 });
    }),
  fitView: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        preset: z.enum(['fitSheet', 'fitSelection', 'actualSize', 'in', 'out']),
        selectionUuids: uuids.default([]),
        viewport: z.object({
          width: z.number().min(1).max(20000),
          height: z.number().min(1).max(20000),
        }),
        current: z.object({ x: z.number(), y: z.number(), scale: z.number() }),
      }),
    )
    .query(({ input }) => ({
      view: zoomPreset(
        input.preset,
        toSchematic(input.schematic),
        input.selectionUuids,
        input.viewport,
        input.current,
      ),
    })),
});
