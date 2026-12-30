/**
 * KiCad schematic wiring procedures (slice 28): routing, snapping,
 * junctions/no-connects, bus aliases/entries, label placement, wire
 * drag/break/delete, net colours and hover readout over the shared
 * pure engine. Spread into the kicad router as
 * `kicad.schematicWiring.*`, auto-MCP.
 */

import { addBusEntry } from '@dockflow/client/lib/kicad/add-bus-entry';
import { addWire } from '@dockflow/client/lib/kicad/add-wire';
import { assignNetColor } from '@dockflow/client/lib/kicad/assign-net-color';
import { breakWireAt } from '@dockflow/client/lib/kicad/break-wire-at';
import { busMembersAt } from '@dockflow/client/lib/kicad/bus-members-at';
import { busNameInfo } from '@dockflow/client/lib/kicad/bus-name-info';
import { deleteWireChain } from '@dockflow/client/lib/kicad/delete-wire-chain';
import { deleteWireSegment } from '@dockflow/client/lib/kicad/delete-wire-segment';
import { dragWireEndpoint } from '@dockflow/client/lib/kicad/drag-wire-endpoint';
import { dragWireSegment } from '@dockflow/client/lib/kicad/drag-wire-segment';
import { netAtPoint } from '@dockflow/client/lib/kicad/net-at-point';
import { placeLabel } from '@dockflow/client/lib/kicad/place-label';
import { routeWire } from '@dockflow/client/lib/kicad/route-wire';
import { setBusAlias } from '@dockflow/client/lib/kicad/set-bus-alias';
import { snapEndpoint } from '@dockflow/client/lib/kicad/snap-endpoint';
import { toggleJunction } from '@dockflow/client/lib/kicad/toggle-junction';
import { toggleNoConnect } from '@dockflow/client/lib/kicad/toggle-no-connect';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const strip = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});
const point = z.tuple([z.number(), z.number()]);
const routeMode = z.enum(['orthogonal', 'diagonal45', 'free']);

export const kicadSchematicWiringRouter = t.router({
  route: protectedProcedure
    .input(z.object({ from: point, to: point, mode: routeMode.default('orthogonal') }))
    .query(({ input }) => ({ points: routeWire(input.from, input.to, input.mode) })),
  snap: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        point,
        tolerance: z.number().min(0).max(25.4).default(2.54),
      }),
    )
    .query(({ input }) => ({
      target: snapEndpoint(toSchematic(input.schematic), input.point, input.tolerance),
    })),
  addWire: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        points: z.array(point).min(2).max(1000),
        kind: z.enum(['wire', 'bus']).default('wire'),
        color: z.string().max(32).optional(),
        width: z.number().min(0).max(10).optional(),
      }),
    )
    .mutation(({ input }) => {
      const result = addWire(toSchematic(input.schematic), input.points, omitUndefined(input));
      return {
        schematic: strip(result.schematic),
        wire: result.wire,
        junctionsAdded: result.junctionsAdded,
      };
    }),
  toggleJunction: protectedProcedure
    .input(z.object({ schematic: schematicInput, point }))
    .mutation(({ input }) => {
      const result = toggleJunction(toSchematic(input.schematic), input.point);
      return { schematic: strip(result.schematic), placed: result.placed };
    }),
  toggleNoConnect: protectedProcedure
    .input(z.object({ schematic: schematicInput, point }))
    .mutation(({ input }) => {
      const result = toggleNoConnect(toSchematic(input.schematic), input.point);
      return { schematic: strip(result.schematic), placed: result.placed };
    }),
  busName: protectedProcedure
    .input(z.object({ schematic: schematicInput, text: z.string().max(500) }))
    .query(({ input }) => busNameInfo(toSchematic(input.schematic), input.text)),
  setBusAlias: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        name: z.string().min(1).max(100),
        members: z.array(z.string().max(100)).max(1024),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(setBusAlias(toSchematic(input.schematic), input.name, input.members)),
    })),
  addBusEntry: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        point,
        dx: z.number().default(2.54),
        dy: z.number().default(2.54),
      }),
    )
    .mutation(({ input }) => {
      const result = addBusEntry(toSchematic(input.schematic), input.point, input);
      return { schematic: strip(result.schematic), entry: result.entry, onBus: result.onBus };
    }),
  busMembersAt: protectedProcedure
    .input(z.object({ schematic: schematicInput, point }))
    .query(({ input }) => ({
      members: busMembersAt(toSchematic(input.schematic), input.point),
    })),
  dragSegment: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        segmentIndex: z.number().int().min(0).max(999),
        delta: point,
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        dragWireSegment(toSchematic(input.schematic), input.uuid, input.segmentIndex, input.delta),
      ),
    })),
  dragEndpoint: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        end: z.enum(['start', 'end']),
        point,
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        dragWireEndpoint(toSchematic(input.schematic), input.uuid, input.end, input.point),
      ),
    })),
  breakWire: protectedProcedure
    .input(z.object({ schematic: schematicInput, uuid: z.string().max(64), point }))
    .mutation(({ input }) => {
      const result = breakWireAt(toSchematic(input.schematic), input.uuid, input.point);
      return { schematic: strip(result.schematic), wires: result.wires };
    }),
  deleteWire: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        uuid: z.string().max(64),
        mode: z.enum(['segment', 'chain']).default('chain'),
        segmentIndex: z.number().int().min(0).max(999).default(0),
      }),
    )
    .mutation(({ input }) => {
      const schematic = toSchematic(input.schematic);
      if (input.mode === 'segment') {
        return {
          schematic: strip(deleteWireSegment(schematic, input.uuid, input.segmentIndex)),
          removed: [input.uuid],
        };
      }
      const result = deleteWireChain(schematic, input.uuid);
      return { schematic: strip(result.schematic), removed: result.removed };
    }),
  placeLabel: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        text: z.string().min(1).max(500),
        x: z.number(),
        y: z.number(),
        kind: z.enum(['label', 'global_label', 'hierarchical_label']).default('label'),
        shape: z.enum(['input', 'output', 'bidirectional', 'tri_state', 'passive']).optional(),
        angle: z.number().optional(),
        justify: z.enum(['left', 'right', 'center']).optional(),
        fontSize: z.number().min(0.1).max(50).optional(),
        bold: z.boolean().optional(),
        italic: z.boolean().optional(),
        color: z.string().max(32).optional(),
        autoplace: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const result = placeLabel(toSchematic(input.schematic), omitUndefined(input));
      return { schematic: strip(result.schematic), label: result.label };
    }),
  assignNetColor: protectedProcedure
    .input(
      z.object({
        schematic: schematicInput,
        netName: z.string().min(1).max(200),
        color: z.string().max(32).nullable(),
        width: z.number().min(0).max(10).optional(),
      }),
    )
    .mutation(({ input }) => ({
      schematic: strip(
        assignNetColor(toSchematic(input.schematic), input.netName, input.color, input.width),
      ),
    })),
  netAtPoint: protectedProcedure
    .input(z.object({ schematic: schematicInput, point }))
    .query(({ input }) => ({ net: netAtPoint(toSchematic(input.schematic), input.point) })),
});
