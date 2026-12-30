/**
 * KiCad placement procedures (slice 10): align/distribute, grid/circle
 * arrange, arrays, duplicate, exact position, lock. Spread into the kicad
 * router as `kicad.placement.*`, auto-projected as MCP tools.
 */

import { alignFootprints } from '@dockflow/client/lib/kicad/align-footprints';
import { arrangeCircle } from '@dockflow/client/lib/kicad/arrange-circle';
import { arrangeGrid } from '@dockflow/client/lib/kicad/arrange-grid';
import { arrayFootprint } from '@dockflow/client/lib/kicad/array-footprint';
import { copyGroup } from '@dockflow/client/lib/kicad/copy-group';
import { courtyardHalos } from '@dockflow/client/lib/kicad/courtyard-halos';
import { createGroup } from '@dockflow/client/lib/kicad/create-group';
import { deleteGroup } from '@dockflow/client/lib/kicad/delete-group';
import { distributeFootprints } from '@dockflow/client/lib/kicad/distribute-footprints';
import { dragFootprintWithConnectedTracks } from '@dockflow/client/lib/kicad/drag-footprint-with-connected-tracks';
import { duplicateFootprint } from '@dockflow/client/lib/kicad/duplicate-footprint';
import { moveGroup } from '@dockflow/client/lib/kicad/move-group';
import { nextReference } from '@dockflow/client/lib/kicad/next-reference';
import { footprintBounds } from '@dockflow/client/lib/kicad/placement-footprint-bounds';
import { ratsnestView } from '@dockflow/client/lib/kicad/ratsnest-view';
import { resolveNetClass } from '@dockflow/client/lib/kicad/resolve-net-class';
import { rotateGroup } from '@dockflow/client/lib/kicad/rotate-group';
import { setFootprintPosition } from '@dockflow/client/lib/kicad/set-footprint-position';
import { setFootprintProperties } from '@dockflow/client/lib/kicad/set-footprint-properties';
import { setFootprintsLocked } from '@dockflow/client/lib/kicad/set-footprints-locked';
import { setItemsLocked } from '@dockflow/client/lib/kicad/set-items-locked';
import { swapFootprint } from '@dockflow/client/lib/kicad/swap-footprint';
import { updateFootprintsFromLibrary } from '@dockflow/client/lib/kicad/update-footprints-from-library';
import { updateGroup } from '@dockflow/client/lib/kicad/update-group';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { z } from 'zod';
import { boardInput, toBoard } from './kicad-board-input';
import { setupInput, toSetup } from './kicad-setup';
import { protectedProcedure, t } from './procedure';

const uuids = z.array(z.string().max(64)).min(1).max(10000);
const finiteBound = z.number().finite().min(-100000).max(100000);
const templateInput = z.object({
  libId: z.string().min(1).max(200),
  courtyardWidth: z.number().positive().max(10000),
  courtyardHeight: z.number().positive().max(10000),
  pads: z
    .array(
      z.object({
        number: z.string().max(20),
        type: z.enum(['smd', 'thru_hole']),
        shape: z.enum(['rect', 'circle', 'oval', 'roundrect']),
        x: finiteBound,
        y: finiteBound,
        width: z.number().positive().max(1000),
        height: z.number().positive().max(1000),
        drill: z.number().positive().max(1000).optional(),
        layers: z.array(z.string().max(20)).max(8),
        netId: z.number().int().default(0),
      }),
    )
    .max(2000),
});
const finite = z.number().finite().min(-100000).max(100000);

export const kicadPlacementRouter = t.router({
  align: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuids,
        mode: z.enum(['left', 'center-x', 'right', 'top', 'center-y', 'bottom']),
      }),
    )
    .mutation(({ input }) => alignFootprints(toBoard(input.board), input.uuids, input.mode)),
  distribute: protectedProcedure
    .input(z.object({ board: boardInput, uuids, axis: z.enum(['horizontal', 'vertical']) }))
    .mutation(({ input }) => distributeFootprints(toBoard(input.board), input.uuids, input.axis)),
  arrangeGrid: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuids,
        columns: z.number().int().min(1).max(1000),
        pitchX: finite,
        pitchY: finite,
        originX: finite.optional(),
        originY: finite.optional(),
        order: z.enum(['selection', 'reference']).optional(),
      }),
    )
    .mutation(({ input }) => {
      const { board, uuids: ids, ...options } = input;
      return arrangeGrid(toBoard(board), ids, omitUndefined(options));
    }),
  arrangeCircle: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuids,
        radius: z.number().positive().max(100000),
        centerX: finite.optional(),
        centerY: finite.optional(),
        startAngle: finite.optional(),
        orient: z.enum(['keep', 'radial', 'tangent']).optional(),
      }),
    )
    .mutation(({ input }) => {
      const { board, uuids: ids, ...options } = input;
      return arrangeCircle(toBoard(board), ids, omitUndefined(options));
    }),
  duplicate: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuid: z.string().max(64),
        offsetX: finite.default(5),
        offsetY: finite.default(0),
      }),
    )
    .mutation(({ input }) =>
      duplicateFootprint(toBoard(input.board), input.uuid, input.offsetX, input.offsetY),
    ),
  array: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuid: z.string().max(64),
        options: z.discriminatedUnion('kind', [
          z.object({
            kind: z.literal('linear'),
            count: z.number().int().min(2).max(1000),
            pitchX: finite,
            pitchY: finite,
            angleStep: finite.optional(),
          }),
          z.object({
            kind: z.literal('grid'),
            rows: z.number().int().min(1).max(1000),
            columns: z.number().int().min(1).max(1000),
            pitchX: finite,
            pitchY: finite,
          }),
          z.object({
            kind: z.literal('circular'),
            count: z.number().int().min(2).max(1000),
            radius: z.number().positive().max(100000),
            startAngle: finite.optional(),
            angleStep: finite.optional(),
            orient: z.enum(['keep', 'radial', 'tangent']).optional(),
          }),
        ]),
      }),
    )
    .mutation(({ input }) => arrayFootprint(toBoard(input.board), input.uuid, input.options)),
  setPosition: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuid: z.string().max(64),
        x: finite.optional(),
        y: finite.optional(),
        angle: finite.optional(),
        layer: z.string().max(20).optional(),
        locked: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const { board, uuid, ...position } = input;
      return setFootprintPosition(toBoard(board), uuid, omitUndefined(position));
    }),
  dragConnected: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuid: z.string().max(64),
        dx: finite,
        dy: finite,
      }),
    )
    .mutation(({ input }) =>
      dragFootprintWithConnectedTracks(toBoard(input.board), input.uuid, input.dx, input.dy),
    ),
  setLocked: protectedProcedure
    .input(z.object({ board: boardInput, uuids, locked: z.boolean() }))
    .mutation(({ input }) => setFootprintsLocked(toBoard(input.board), input.uuids, input.locked)),
  bounds: protectedProcedure
    .input(z.object({ board: boardInput, uuid: z.string().max(64) }))
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const fp = board.footprints.find((entry) => entry.uuid === input.uuid);
      if (!fp) throw new Error('footprint not found');
      return { bounds: footprintBounds(fp), nextReference: nextReference(board, fp.reference) };
    }),
  properties: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        uuid: z.string().max(64),
        reference: z.string().max(64).optional(),
        value: z.string().max(200).optional(),
        fields: z.record(z.string().max(100), z.string().max(500).nullable()).optional(),
        dnp: z.boolean().optional(),
        excludeFromBom: z.boolean().optional(),
        excludeFromPos: z.boolean().optional(),
        excludeFromSim: z.boolean().optional(),
        boardOnly: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const { board, uuid, ...patch } = input;
      return setFootprintProperties(toBoard(board), uuid, omitUndefined(patch));
    }),
  swapFootprint: protectedProcedure
    .input(z.object({ board: boardInput, uuid: z.string().max(64), template: templateInput }))
    .mutation(({ input }) => swapFootprint(toBoard(input.board), input.uuid, input.template)),
  updateFromLibrary: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        templates: z.array(templateInput).min(1).max(1000),
        uuids: uuids.optional(),
      }),
    )
    .mutation(({ input }) =>
      updateFootprintsFromLibrary(toBoard(input.board), input.templates, input.uuids),
    ),
  setItemsLocked: protectedProcedure
    .input(z.object({ board: boardInput, uuids, locked: z.boolean() }))
    .mutation(({ input }) => setItemsLocked(toBoard(input.board), input.uuids, input.locked)),
  group: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        op: z.enum(['create', 'update', 'delete', 'move', 'rotate', 'copy']),
        groupUuid: z.string().max(64).optional(),
        name: z.string().max(200).optional(),
        members: z.array(z.string().max(64)).max(100000).optional(),
        dx: finite.default(0),
        dy: finite.default(0),
        degrees: finite.default(0),
      }),
    )
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const needGroup = () => {
        if (!input.groupUuid) throw new Error('groupUuid is required');
        return input.groupUuid;
      };
      switch (input.op) {
        case 'create':
          return createGroup(board, input.name ?? '', input.members ?? []);
        case 'update':
          return updateGroup(
            board,
            needGroup(),
            omitUndefined({ name: input.name, members: input.members }),
          );
        case 'delete':
          return deleteGroup(board, needGroup());
        case 'move':
          return moveGroup(board, needGroup(), input.dx, input.dy);
        case 'rotate':
          return rotateGroup(board, needGroup(), input.degrees);
        case 'copy':
          return copyGroup(board, needGroup(), input.dx, input.dy);
      }
    }),
  ratsnestView: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        mode: z.enum(['all', 'net', 'footprint']).default('all'),
        netId: z.number().int().optional(),
        footprintUuid: z.string().max(64).optional(),
        setup: setupInput.optional(),
      }),
    )
    .mutation(({ input }) => {
      const setup = input.setup ? toSetup(input.setup) : null;
      return {
        lines: ratsnestView(toBoard(input.board), {
          mode: input.mode,
          ...omitUndefined({ netId: input.netId, footprintUuid: input.footprintUuid }),
          ...(setup
            ? {
                netClassOf: (net: string) => {
                  const netClass = resolveNetClass(setup, net);
                  return omitUndefined({
                    name: netClass.name,
                    colour: netClass.colour,
                    visible: netClass.visible,
                  });
                },
              }
            : {}),
        }),
      };
    }),
  courtyardHalos: protectedProcedure
    .input(z.object({ board: boardInput, clearance: z.number().min(0).max(100).default(0.25) }))
    .mutation(({ input }) => courtyardHalos(toBoard(input.board), input.clearance)),
});
