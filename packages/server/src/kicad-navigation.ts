/**
 * KiCad board navigation procedures (slice 40): catalogue, selection
 * filter, box select, click cycling, find, measure, net/length/
 * clearance inspectors and zoom-to-fit over the shared pure engine.
 * Spread into the kicad router as `kicad.navigation.*`, auto-MCP.
 */

import { boardCatalogueBounds } from '@dockflow/client/lib/kicad/board-catalogue-bounds';
import { boardItems } from '@dockflow/client/lib/kicad/board-items';
import { boxSelect } from '@dockflow/client/lib/kicad/box-select';
import { cycleAtPoint } from '@dockflow/client/lib/kicad/cycle-at-point';
import { filterItems } from '@dockflow/client/lib/kicad/filter-items';
import { findOnBoard } from '@dockflow/client/lib/kicad/find-on-board';
import { inspectClearance } from '@dockflow/client/lib/kicad/inspect-clearance';
import { inspectLengths } from '@dockflow/client/lib/kicad/inspect-lengths';
import { inspectNet } from '@dockflow/client/lib/kicad/inspect-net';
import { itemCounts } from '@dockflow/client/lib/kicad/item-counts';
import { measure } from '@dockflow/client/lib/kicad/measure';
import { normalizeSelectionFilter } from '@dockflow/client/lib/kicad/normalize-selection-filter';
import { zoomFit } from '@dockflow/client/lib/kicad/zoom-fit';
import { z } from 'zod';
import { boardInput, pointInput, toBoard } from './kicad-board-input';
import { protectedProcedure, t } from './procedure';

const filterInput = z
  .object({
    kinds: z.array(z.string().max(20)).max(16).optional(),
    layers: z.array(z.string().max(40)).max(64).optional(),
  })
  .optional();
const boundsInput = z.object({
  minX: z.number(),
  minY: z.number(),
  maxX: z.number(),
  maxY: z.number(),
});

export const kicadNavigationRouter = t.router({
  catalogue: protectedProcedure.input(z.object({ board: boardInput })).query(({ input }) => {
    const items = boardItems(toBoard(input.board));
    return { items, counts: itemCounts(items), bounds: boardCatalogueBounds(toBoard(input.board)) };
  }),
  filter: protectedProcedure
    .input(z.object({ board: boardInput, filter: filterInput }))
    .query(({ input }) => ({
      items: filterItems(boardItems(toBoard(input.board)), normalizeSelectionFilter(input.filter)),
    })),
  boxSelect: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        rect: boundsInput,
        filter: filterInput,
        mode: z.enum(['intersect', 'contain']).optional(),
      }),
    )
    .query(({ input }) => ({
      uuids: boxSelect(
        toBoard(input.board),
        input.rect,
        normalizeSelectionFilter(input.filter),
        input.mode ?? 'intersect',
      ),
    })),
  cycle: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        point: pointInput,
        filter: filterInput,
        currentUuid: z.string().max(200).nullable().optional(),
      }),
    )
    .query(({ input }) => ({
      item: cycleAtPoint(
        toBoard(input.board),
        input.point,
        normalizeSelectionFilter(input.filter),
        input.currentUuid ?? null,
      ),
    })),
  find: protectedProcedure
    .input(z.object({ board: boardInput, query: z.string().max(200) }))
    .query(({ input }) => ({ hits: findOnBoard(toBoard(input.board), input.query) })),
  measure: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        from: pointInput,
        to: pointInput,
        gridMm: z.number().min(0).max(100).optional(),
        thresholdMm: z.number().min(0).max(100).optional(),
        snap: z.boolean().optional(),
      }),
    )
    .query(({ input }) => ({
      measurement: measure(toBoard(input.board), input.from, input.to, {
        ...(input.gridMm !== undefined ? { gridMm: input.gridMm } : {}),
        ...(input.thresholdMm !== undefined ? { thresholdMm: input.thresholdMm } : {}),
        ...(input.snap !== undefined ? { snap: input.snap } : {}),
      }),
    })),
  inspectNet: protectedProcedure
    .input(z.object({ board: boardInput, netId: z.number().int() }))
    .query(({ input }) => ({ inspection: inspectNet(toBoard(input.board), input.netId) })),
  inspectLength: protectedProcedure
    .input(z.object({ board: boardInput }))
    .query(({ input }) => inspectLengths(toBoard(input.board))),
  inspectClearance: protectedProcedure
    .input(z.object({ board: boardInput, uuid: z.string().max(200) }))
    .query(({ input }) => inspectClearance(toBoard(input.board), input.uuid)),
  zoomFit: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        bounds: boundsInput.optional(),
        viewport: z.object({
          width: z.number().positive().max(20000),
          height: z.number().positive().max(20000),
        }),
      }),
    )
    .query(({ input }) => {
      const bounds = input.bounds ?? boardCatalogueBounds(toBoard(input.board));
      return { view: bounds ? zoomFit(bounds, input.viewport) : null, bounds };
    }),
});
