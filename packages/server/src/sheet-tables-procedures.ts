import { sheetWorkbookSchema } from '@dockflow/plugin-sheet/functions/sheet-model';
import {
  convertTableToRange,
  createTable,
  listTables,
  removeTableDuplicates,
  renameTable,
  resizeTable,
  setCalculatedColumn,
  setTableOptions,
  setTableTotal,
} from '@dockflow/plugin-sheet/functions/sheet-tables';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Insert > Tables procedures (slice 13, .agents/notes/requirements/sheet-tables.md),
 * spread into the sheet router; auto-project as MCP tools.
 */
const workbookInput = { workbook: sheetWorkbookSchema };
const tableInput = { ...workbookInput, tableName: z.string().min(1).max(255) };
const columnInput = z.union([z.string().min(1).max(255), z.number().int().min(0)]);
const optionsInput = z
  .object({
    bandedRows: z.boolean().optional(),
    bandedColumns: z.boolean().optional(),
    firstColumn: z.boolean().optional(),
    lastColumn: z.boolean().optional(),
    filterButtons: z.boolean().optional(),
  })
  .optional();

export const sheetTablesProcedures = {
  tables: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema }))
    .query(({ input }) => listTables(input.workbook)),
  createTable: protectedProcedure
    .input(
      z.object({
        ...workbookInput,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        hasHeaders: z.boolean().optional(),
        name: z.string().min(1).max(255).optional(),
        styleId: z.string().min(1).max(255).optional(),
        options: optionsInput,
      }),
    )
    .mutation(({ input }) => createTable(input.workbook, input)),
  renameTable: protectedProcedure
    .input(z.object({ ...tableInput, newName: z.string().min(1).max(255) }))
    .mutation(({ input }) => renameTable(input.workbook, input)),
  resizeTable: protectedProcedure
    .input(z.object({ ...tableInput, range: z.string().min(1).max(64) }))
    .mutation(({ input }) => resizeTable(input.workbook, input)),
  convertTableToRange: protectedProcedure
    .input(z.object(tableInput))
    .mutation(({ input }) => convertTableToRange(input.workbook, input)),
  setTableOptions: protectedProcedure
    .input(
      z.object({
        ...tableInput,
        styleId: z.string().min(1).max(255).optional(),
        headerRow: z.boolean().optional(),
        totalRow: z.boolean().optional(),
        options: optionsInput,
      }),
    )
    .mutation(({ input }) => setTableOptions(input.workbook, input)),
  setTableTotal: protectedProcedure
    .input(
      z.object({
        ...tableInput,
        column: columnInput,
        totalFunction: z
          .enum([
            'none',
            'average',
            'count',
            'countNums',
            'max',
            'min',
            'sum',
            'stdDev',
            'var',
            'custom',
          ])
          .optional(),
        label: z.string().max(255).optional(),
        formula: z.string().min(1).max(8192).optional(),
      }),
    )
    .mutation(({ input }) => setTableTotal(input.workbook, input)),
  setCalculatedColumn: protectedProcedure
    .input(z.object({ ...tableInput, column: columnInput, formula: z.string().min(1).max(8192) }))
    .mutation(({ input }) => setCalculatedColumn(input.workbook, input)),
  removeTableDuplicates: protectedProcedure
    .input(z.object({ ...tableInput, columns: z.array(columnInput).max(1024).optional() }))
    .mutation(({ input }) => removeTableDuplicates(input.workbook, input)),
};
