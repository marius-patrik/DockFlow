/**
 * KiCad schematic symbol procedures (slice 27): chooser, multi-unit
 * placement/swap, pin table, change/update-from-library, link status
 * and symbol properties over the shared pure engine. Spread into the
 * kicad router as `kicad.schematicSymbols.*`, auto-MCP.
 */

import { applySymbolProperties } from '@dockflow/client/lib/kicad/apply-symbol-properties';
import { changeSymbol } from '@dockflow/client/lib/kicad/change-symbol';
import { chooserEntries } from '@dockflow/client/lib/kicad/chooser-entries';
import { normalizeSymbolChooserState } from '@dockflow/client/lib/kicad/normalize-symbol-chooser-state';
import { pinTable } from '@dockflow/client/lib/kicad/pin-table';
import { placeSymbolUnit } from '@dockflow/client/lib/kicad/place-symbol-unit';
import { swapGates } from '@dockflow/client/lib/kicad/swap-gates';
import { swapUnits } from '@dockflow/client/lib/kicad/swap-units';
import {
  BUILTIN_SYMBOLS,
  symbolBodyStyles,
  symbolUnitCount,
} from '@dockflow/client/lib/kicad/symbol-library';
import { symbolLinkStatus } from '@dockflow/client/lib/kicad/symbol-link-status';
import { symbolProperties } from '@dockflow/client/lib/kicad/symbol-properties';
import { updateSymbolsFromLibrary } from '@dockflow/client/lib/kicad/update-symbols-from-library';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});
const mergeMode = z.enum(['keep', 'library', 'reset']).default('keep');
const chooserState = z
  .object({
    recents: z.array(z.string().max(200)).max(24).default([]),
    favourites: z.array(z.string().max(200)).max(128).default([]),
  })
  .default({ recents: [], favourites: [] });

export const kicadSchematicSymbolsRouter = t.router({
  chooser: protectedProcedure
    .input(z.object({ query: z.string().max(200).default(''), state: chooserState }))
    .query(({ input }) =>
      chooserEntries(BUILTIN_SYMBOLS, input.query, normalizeSymbolChooserState(input.state)).map(
        (entry) => ({
          libId: entry.def.libId,
          name: entry.def.name,
          description: entry.def.description,
          keywords: entry.def.keywords,
          footprint: entry.def.footprint,
          datasheet: entry.def.datasheet ?? '',
          referencePrefix: entry.def.referencePrefix,
          score: entry.score,
          recent: entry.recent,
          favourite: entry.favourite,
          unitCount: entry.unitCount,
          bodyStyles: entry.bodyStyles,
          pinCount: entry.pinCount,
          pins: entry.def.pins,
          graphics: entry.def.graphics,
        }),
      ),
    ),
  place: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        libId: z.string().max(200),
        x: z.number(),
        y: z.number(),
        unit: z.number().int().min(1).max(64).optional(),
        bodyStyle: z.union([z.literal(1), z.literal(2)]).optional(),
        reference: z.string().max(64).optional(),
        value: z.string().max(200).optional(),
        angle: z.number().optional(),
      }),
    )
    .mutation(({ input }) => {
      const def = BUILTIN_SYMBOLS.find((symbol) => symbol.libId === input.libId);
      if (!def) throw new Error(`Unknown symbol ${input.libId}; search the library first`);
      const result = placeSymbolUnit(toSchematic(input.schematic), def, input);
      return {
        placed: result.placed,
        nextUnit: result.nextUnit,
        schematic: strip(result.schematic),
      };
    }),
  pinTable: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuid: z.string().max(64) }))
    .query(({ input }) => ({ rows: pinTable(toSchematic(input.schematic), input.uuid) })),
  swapUnits: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuidA: z.string().max(64).optional(),
        uuidB: z.string().max(64).optional(),
        reference: z.string().max(64).optional(),
        unitA: z.number().int().min(1).max(64).optional(),
        unitB: z.number().int().min(1).max(64).optional(),
      }),
    )
    .mutation(({ input }) => {
      const schematic = toSchematic(input.schematic);
      const result =
        input.reference && input.unitA && input.unitB
          ? swapGates(schematic, input.reference, input.unitA, input.unitB)
          : swapUnits(schematic, input.uuidA ?? '', input.uuidB ?? '');
      return {
        schematic: strip(result.schematic),
        swapped: result.swapped,
        message: result.message,
      };
    }),
  change: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        libId: z.string().max(200),
        mode: mergeMode,
      }),
    )
    .mutation(({ input }) => {
      const def = BUILTIN_SYMBOLS.find((symbol) => symbol.libId === input.libId);
      if (!def) throw new Error(`Unknown symbol ${input.libId}; search the library first`);
      const result = changeSymbol(toSchematic(input.schematic), input.uuid, def, input.mode);
      return {
        schematic: strip(result.schematic),
        changed: result.changed,
        message: result.message,
      };
    }),
  updateFromLibrary: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64).optional(),
        mode: mergeMode,
      }),
    )
    .mutation(({ input }) => {
      const result = updateSymbolsFromLibrary(toSchematic(input.schematic), BUILTIN_SYMBOLS, input);
      return {
        schematic: strip(result.schematic),
        updated: result.updated,
        unchanged: result.unchanged,
        missing: result.missing,
      };
    }),
  linkStatus: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => ({ statuses: symbolLinkStatus(toSchematic(input.schematic)) })),
  properties: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuid: z.string().max(64) }))
    .query(({ input }) => ({
      properties: symbolProperties(toSchematic(input.schematic), input.uuid),
    })),
  applyProperties: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        properties: z.object({
          reference: z.string().max(64),
          value: z.string().max(200),
          footprint: z.string().max(300),
          datasheet: z.string().max(2000),
          x: z.number(),
          y: z.number(),
          angle: z.number(),
          mirror: z.enum(['x', 'y']).nullable(),
          unit: z.number().int().min(1).max(64),
          bodyStyle: z.union([z.literal(1), z.literal(2)]),
          dnp: z.boolean(),
          inBom: z.boolean(),
          onBoard: z.boolean(),
          excludeFromSim: z.boolean(),
          fields: z
            .array(
              z.object({
                name: z.string().min(1).max(80),
                value: z.string().max(2000),
                visible: z.boolean(),
              }),
            )
            .max(128),
        }),
      }),
    )
    .mutation(({ input }) => {
      const result = applySymbolProperties(
        toSchematic(input.schematic),
        input.uuid,
        input.properties,
      );
      return {
        schematic: strip(result.schematic),
        applied: result.applied,
        message: result.message,
      };
    }),
  catalogue: protectedProcedure.query(() =>
    BUILTIN_SYMBOLS.map((def) => ({
      libId: def.libId,
      unitCount: symbolUnitCount(def),
      bodyStyles: symbolBodyStyles(def),
    })),
  ),
});
