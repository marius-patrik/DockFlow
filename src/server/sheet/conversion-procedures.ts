import { z } from 'zod';
import { sheetWorkbooks } from '../../db/schema';
import { sheetWorkbookSchema } from '../../lib/sheet-model';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { protectedProcedure, requireDb } from '../procedure';
import { calculateWorkbook, withComputedValues } from '../sheet-calc';
import { delimitedToWorkbook, workbookToDelimited } from '../sheet-csv';
import { evaluateConditionalFormats, evaluateDataValidations } from '../sheet-rules';
import { workbookToXlsx, xlsxToWorkbook } from '../sheet-xlsx';
import { resolveWorkbookInput } from './resolve-workbook-input';
import { MAX_XLSX_BYTES, nameInput } from './sheet-inputs';
import { workbookToClient } from './workbook-to-client';

export const conversionProcedures = {
  /** Server formula calculation over an ad-hoc workbook snapshot. */
  calculate: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema }))
    .mutation(({ input }) => ({
      computed: calculateWorkbook(input.workbook),
      workbook: withComputedValues(input.workbook),
    })),
  importXlsx: protectedProcedure
    .input(
      z.object({
        name: nameInput,
        dataBase64: z
          .string()
          .min(1)
          .max(Math.ceil(MAX_XLSX_BYTES * 1.4)),
        save: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = decodeBase64WithCap(input.dataBase64, MAX_XLSX_BYTES);
      const workbook = withComputedValues(await xlsxToWorkbook(bytes, input.name));
      if (!input.save) return { id: null, name: input.name, workbook };
      const db = requireDb();
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name: input.name, workbook })
        .returning();
      return workbookToClient(row);
    }),
  exportXlsx: protectedProcedure
    .input(
      z.object({
        id: z.number().int().optional(),
        workbook: sheetWorkbookSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const workbook = await resolveWorkbookInput(ctx.session.user.id, input);
      const bytes = await workbookToXlsx(workbook);
      return {
        name: `${workbook.name.replace(/[^\w.-]+/g, '_')}.xlsx`,
        dataBase64: bytes.toString('base64'),
        bytes: bytes.length,
      };
    }),
  importDelimited: protectedProcedure
    .input(
      z.object({
        name: nameInput,
        text: z.string().max(16 * 1024 * 1024),
        delimiter: z.enum([',', '\t']).default(','),
        save: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const workbook = delimitedToWorkbook(input.text, input.name, input.delimiter);
      if (!input.save) return { id: null, name: input.name, workbook };
      const db = requireDb();
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name: input.name, workbook })
        .returning();
      return workbookToClient(row);
    }),
  exportDelimited: protectedProcedure
    .input(
      z.object({
        id: z.number().int().optional(),
        workbook: sheetWorkbookSchema.optional(),
        delimiter: z.enum([',', '\t']).default(','),
        sheetName: z.string().max(255).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const workbook = await resolveWorkbookInput(ctx.session.user.id, input);
      const text = workbookToDelimited(workbook, input.delimiter, input.sheetName);
      const ext = input.delimiter === '\t' ? 'tsv' : 'csv';
      return {
        name: `${workbook.name.replace(/[^\w.-]+/g, '_')}.${ext}`,
        text,
        bytes: Buffer.byteLength(text),
      };
    }),
  /** Evaluate conditional formats + data validations server-side. */
  evaluateRules: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema }))
    .mutation(({ input }) => ({
      conditionalMatches: evaluateConditionalFormats(input.workbook),
      invalidCells: evaluateDataValidations(input.workbook),
    })),
};
