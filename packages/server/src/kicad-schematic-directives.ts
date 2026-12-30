/**
 * KiCad schematic directives procedures (slice 38): pin swapping,
 * unit auto-placement, net-class directive labels with rule
 * parameters, assignments and directive inventory over the shared
 * pure engine. Spread into the kicad router as
 * `kicad.schematicDirectives.*`, auto-MCP.
 */

import { autoPlaceRemainingUnits } from '@dockflow/client/lib/kicad/auto-place-remaining-units';
import { classifySchematicText } from '@dockflow/client/lib/kicad/classify-schematic-text';
import { clearPinSwaps } from '@dockflow/client/lib/kicad/clear-pin-swaps';
import { directiveInventory } from '@dockflow/client/lib/kicad/directive-inventory';
import { netClassAssignments } from '@dockflow/client/lib/kicad/net-class-assignments';
import { placeNetClassDirective } from '@dockflow/client/lib/kicad/place-net-class-directive';
import { removeNetClassDirective } from '@dockflow/client/lib/kicad/remove-net-class-directive';
import { swapPins } from '@dockflow/client/lib/kicad/swap-pins';
import { swappablePinGroups } from '@dockflow/client/lib/kicad/swappable-pin-groups';
import { updateNetClassDirective } from '@dockflow/client/lib/kicad/update-net-class-directive';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});

const ruleParams = z
  .object({
    clearance: z.number().min(0).max(100).optional(),
    trackWidth: z.number().min(0).max(100).optional(),
    viaDiameter: z.number().min(0).max(100).optional(),
    viaDrill: z.number().min(0).max(100).optional(),
    diffPairWidth: z.number().min(0).max(100).optional(),
    diffPairGap: z.number().min(0).max(100).optional(),
    priority: z.number().int().min(-1000).max(1000).optional(),
  })
  .optional();

export const kicadSchematicDirectivesRouter = t.router({
  pinGroups: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuid: z.string().max(64) }))
    .query(({ input }) => ({
      groups: swappablePinGroups(toSchematic(input.schematic), input.uuid),
    })),
  swapPins: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        pinA: z.string().max(32),
        pinB: z.string().max(32),
      }),
    )
    .mutation(({ input }) => {
      const result = swapPins(toSchematic(input.schematic), input.uuid, input.pinA, input.pinB);
      return {
        schematic: strip(result.schematic),
        swapped: result.swapped,
        message: result.message,
        pinSwaps: result.pinSwaps,
      };
    }),
  clearPinSwaps: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuid: z.string().max(64) }))
    .mutation(({ input }) => {
      const result = clearPinSwaps(toSchematic(input.schematic), input.uuid);
      return {
        schematic: strip(result.schematic),
        swapped: result.swapped,
        message: result.message,
        pinSwaps: result.pinSwaps,
      };
    }),
  autoPlaceUnits: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        reference: z.string().max(64),
        direction: z.enum(['row', 'column']).optional(),
        columns: z.number().int().min(1).max(64).optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = autoPlaceRemainingUnits(toSchematic(input.schematic), input.reference, input);
      return { schematic: strip(result.schematic), placed: result.placed, message: result.message };
    }),
  placeDirective: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        x: z.number(),
        y: z.number(),
        netClass: z.string().max(200),
        ruleParams,
        angle: z.number().optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = placeNetClassDirective(toSchematic(input.schematic), input);
      return {
        schematic: strip(result.schematic),
        directive: result.directive,
        message: result.message,
      };
    }),
  updateDirective: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        x: z.number().optional(),
        y: z.number().optional(),
        netClass: z.string().max(200).optional(),
        ruleParams,
      }),
    )
    .mutation(({ input }) => {
      const { schematic, uuid, ...patch } = input;
      const result = updateNetClassDirective(toSchematic(schematic), uuid, omitUndefined(patch));
      return {
        schematic: strip(result.schematic),
        updated: result.updated,
        message: result.message,
      };
    }),
  removeDirective: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuid: z.string().max(64) }))
    .mutation(({ input }) => {
      const result = removeNetClassDirective(toSchematic(input.schematic), input.uuid);
      return {
        schematic: strip(result.schematic),
        removed: result.removed,
        message: result.message,
      };
    }),
  assignments: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => ({ assignments: netClassAssignments(toSchematic(input.schematic)) })),
  inventory: protectedProcedure
    .input(z.object({ schematic: schematicInput }))
    .query(({ input }) => directiveInventory(toSchematic(input.schematic))),
  classify: protectedProcedure
    .input(z.object({ text: z.string().max(2000) }))
    .query(({ input }) => ({ kind: classifySchematicText(input.text) })),
});
