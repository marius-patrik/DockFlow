import { detectHyperlinks } from '@dockflow/client/lib/detect-hyperlinks';
import { insertSymbol } from '@dockflow/client/lib/insert-symbol';
import { listHyperlinks } from '@dockflow/client/lib/list-hyperlinks';
import { removeHyperlinks } from '@dockflow/client/lib/remove-hyperlinks';
import { resolveHyperlink } from '@dockflow/client/lib/resolve-hyperlink';
import { searchSymbols } from '@dockflow/client/lib/search-symbols';
import { setHyperlink } from '@dockflow/client/lib/set-hyperlink';
import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Insert > Links & Symbols procedures (slice 15,
 * .agents/requirements/sheet-links-symbols.md), spread into the sheet router;
 * auto-project as MCP tools.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const sheetInput = { ...workbookInput, sheetName: z.string().max(255).optional() };

export const sheetLinksProcedures = {
  hyperlinks: protectedProcedure
    .input(z.object(sheetInput))
    .query(({ input }) => listHyperlinks(input.workbook, input)),
  setHyperlink: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        range: z.string().min(1).max(64),
        kind: z.enum(['web', 'email', 'file', 'place', 'newDocument']).optional(),
        target: z.string().min(1).max(2048),
        display: z.string().max(1024).optional(),
        tooltip: z.string().max(1024).optional(),
        subject: z.string().max(512).optional(),
      }),
    )
    .mutation(({ input }) => setHyperlink(input.workbook, input)),
  removeHyperlinks: protectedProcedure
    .input(z.object({ ...sheetInput, range: z.string().min(1).max(64).optional() }))
    .mutation(({ input }) => removeHyperlinks(input.workbook, input)),
  resolveHyperlink: protectedProcedure
    .input(z.object({ ...sheetInput, cell: z.string().min(1).max(64) }))
    .mutation(({ input }) => resolveHyperlink(input.workbook, input)),
  detectHyperlinks: protectedProcedure
    .input(z.object({ ...sheetInput, range: z.string().min(1).max(64).optional() }))
    .mutation(({ input }) => detectHyperlinks(input.workbook, input)),
  symbols: protectedProcedure
    .input(
      z.object({
        query: z.string().max(128).optional(),
        subset: z.string().max(64).optional(),
      }),
    )
    .query(({ input }) => searchSymbols(input)),
  insertSymbol: protectedProcedure
    .input(
      z.object({
        ...sheetInput,
        cell: z.string().min(1).max(64),
        symbol: z.string().min(1).max(16),
        mode: z.enum(['append', 'replace']).optional(),
      }),
    )
    .mutation(({ input }) => insertSymbol(input.workbook, input)),
};
