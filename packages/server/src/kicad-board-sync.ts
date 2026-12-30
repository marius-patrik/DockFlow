/**
 * KiCad board synchronisation procedures (slice 31): forward
 * annotation plan/apply, back-annotation and cross-probing over the
 * shared pure engine. Spread into the kicad router as
 * `kicad.boardSync.*`, auto-MCP.
 */

import { applyForwardAnnotation } from '@dockflow/client/lib/kicad/apply-forward-annotation';
import { backAnnotate } from '@dockflow/client/lib/kicad/back-annotate';
import { footprintForSymbol } from '@dockflow/client/lib/kicad/footprint-for-symbol';
import { planForwardAnnotation } from '@dockflow/client/lib/kicad/plan-forward-annotation';
import { symbolForFootprint } from '@dockflow/client/lib/kicad/symbol-for-footprint';
import { syncReportText } from '@dockflow/client/lib/kicad/sync-report-text';
import { z } from 'zod';
import { boardInput, toBoard } from './kicad-board-input';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { protectedProcedure, t } from './procedure';

const forwardOptions = z.object({
  matchBy: z.enum(['reference', 'path']).default('reference'),
  reassignFootprints: z.boolean().default(true),
  deleteExtraFootprints: z.boolean().default(true),
});
const stripBoard = (board: ReturnType<typeof toBoard>) => ({ ...board, preserved: undefined });
const stripSchematic = (schematic: ReturnType<typeof toSchematic>) => ({
  ...schematic,
  embeddedSymbols: undefined,
  preserved: undefined,
});

export const kicadBoardSyncRouter = t.router({
  planForward: protectedProcedure
    .input(z.object({ board: boardInput, schematic: schematicInput, options: forwardOptions }))
    .mutation(({ input }) => {
      const report = planForwardAnnotation(
        toBoard(input.board),
        toSchematic(input.schematic),
        input.options,
      );
      return { report, text: syncReportText(report, 'forward') };
    }),
  applyForward: protectedProcedure
    .input(z.object({ board: boardInput, schematic: schematicInput, options: forwardOptions }))
    .mutation(({ input }) => {
      const { board, report } = applyForwardAnnotation(
        toBoard(input.board),
        toSchematic(input.schematic),
        input.options,
      );
      return { board: stripBoard(board), report, text: syncReportText(report, 'forward') };
    }),
  backAnnotate: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        schematic: schematicInput,
        options: z.object({
          references: z.boolean().default(true),
          values: z.boolean().default(true),
          footprints: z.boolean().default(true),
        }),
      }),
    )
    .mutation(({ input }) => {
      const { schematic, report } = backAnnotate(
        toBoard(input.board),
        toSchematic(input.schematic),
        input.options,
      );
      return {
        schematic: stripSchematic(schematic),
        report,
        text: syncReportText(report, 'back'),
      };
    }),
  crossProbe: protectedProcedure
    .input(
      z.object({
        board: boardInput,
        schematic: schematicInput,
        symbolUuid: z.string().max(64).optional(),
        footprintUuid: z.string().max(64).optional(),
      }),
    )
    .mutation(({ input }) => {
      const board = toBoard(input.board);
      const schematic = toSchematic(input.schematic);
      if (input.symbolUuid) {
        const symbol = schematic.symbols.find((s) => s.uuid === input.symbolUuid);
        const footprint = symbol ? footprintForSymbol(board, symbol) : undefined;
        return {
          reference: symbol?.reference ?? null,
          symbolUuid: symbol?.uuid ?? null,
          footprintUuid: footprint?.uuid ?? null,
          x: footprint?.x ?? null,
          y: footprint?.y ?? null,
        };
      }
      const footprint = board.footprints.find((fp) => fp.uuid === input.footprintUuid);
      const symbol = footprint ? symbolForFootprint(schematic, footprint) : undefined;
      return {
        reference: footprint?.reference ?? null,
        symbolUuid: symbol?.uuid ?? null,
        footprintUuid: footprint?.uuid ?? null,
        x: symbol?.x ?? null,
        y: symbol?.y ?? null,
      };
    }),
});
