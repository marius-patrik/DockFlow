/**
 * KiCad placement procedures (slice 10): align/distribute, grid/circle
 * arrange, arrays, duplicate, exact position, lock. Spread into the kicad
 * router as `kicad.placement.*`, auto-projected as MCP tools.
 */
import { z } from 'zod';
import {
  alignFootprints,
  arrangeCircle,
  arrangeGrid,
  arrayFootprint,
  distributeFootprints,
  duplicateFootprint,
  footprintBounds,
  nextReference,
  setFootprintPosition,
  setFootprintsLocked,
} from '../lib/kicad/placement';
import { omitUndefined } from '../lib/omit-undefined';
import { boardInput, toBoard } from './kicad-board-input';
import { protectedProcedure, t } from './procedure';

const uuids = z.array(z.string().max(64)).min(1).max(10000);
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
});
