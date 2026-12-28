import { z } from 'zod';
import { sheetWorkbookSchema } from '../lib/sheet-model';
import { cellStyleCatalogue, cellStyleFromSelection } from '../lib/sheet-cell-styles';
import { protectedProcedure } from './procedure';

/**
 * Slice-15 named cell-style procedures unique to this group
 * (docs/plans/sheet-cell-styles.md). The shared apply/upsert/duplicate/
 * delete/merge names keep the slice-12 inputs in
 * `sheet-styles-procedures.ts` that the panel calls; these two are
 * picked explicitly into the sheet router and auto-project as MCP tools.
 */
import { parseA1Range } from '../lib/sheet-a1-range';
import {
  applyCellStyle,
  cellStyleCatalogue,
  cellStyleFormatFromCellStyle,
  cellStyleFromSelection,
  deleteCellStyle,
  duplicateCellStyle,
  mergeCellStyles,
  upsertCellStyle,
} from '../lib/sheet-cell-styles';
import { resolveCellStyle } from '../lib/sheet-format';
import {
  sheetCellStyleFormatSchema,
  sheetFormatPatchSchema,
  sheetWorkbookSchema,
} from '../lib/sheet-model';
 * Home Styles named cell-style procedures (docs/plans/sheet-cell-styles.md),
 * spread into the sheet router; auto-project as MCP tools.
 *
 * Two procedure sets landed in parallel and are unioned here: the
 * named-style variants (`applyNamedCellStyle`, `upsertNamedCellStyle`,
 * `deleteNamedCellStyle`, `mergeNamedCellStyles`) record cell->style
import { sheetFormatPatchSchema, sheetWorkbookSchema } from '../lib/sheet-model';
import { protectedProcedure } from './procedure';

/**
 * spread into the sheet router; auto-project as MCP tools. Slice 12
 * (sheet-styles-procedures) owns the plain apply/upsert/duplicate/delete/
 * merge names; these named-style variants additionally record cell->style
 * assignments, re-apply on modify, track deleted built-ins and merge
 * with skip/overwrite/rename conflict modes; the plain names
 * (`applyCellStyle`, `upsertCellStyle`, `duplicateCellStyle`,
 * `deleteCellStyle`, `mergeCellStyles`) accept both the slice-12
 * input shapes (`styleName`, `patch`, `fromRange`, `source` +
 * `overwrite`) and the slice-15 shapes (`sourceName`/`name`,
 * `format`, `sourceWorkbook` + `onConflict`), since this spread
 * follows sheet-styles-procedures in the sheet router and the panel
 * calls the plain names with both shapes.
 * Home Styles cell-style procedures (docs/plans/sheet-cell-styles.md),
 * spread into the sheet router; auto-project as MCP tools. The plain
 * apply/upsert/duplicate/delete/merge names (slice 15) sit alongside
 * the named-style variants, which additionally record cell->style
 * with skip/overwrite/rename conflict modes. All processing runs here
 * on the server; the panel renders the gallery.
 */
const protectionSchema = z.object({
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
});
const workbookInput = { workbook: sheetWorkbookSchema };
const rangeInput = {
  sheetName: z.string().max(255).optional(),
  range: z.string().min(1).max(64),
};
const applyInput = z.object({
  ...workbookInput,
  ...rangeInput,
  styleName: z.string().min(1).max(255),
const upsertInput = z.object({
  name: z.string().min(1).max(255),
  format: sheetCellStyleFormatSchema.optional(),
  patch: sheetFormatPatchSchema.optional(),
  protection: protectionSchema.optional(),
  category: z.string().max(64).optional(),
  sourceName: z.string().min(1).max(255).optional(),
  fromRange: z.string().min(1).max(64).optional(),
const mergeInput = z.object({
  source: sheetWorkbookSchema.optional(),
  sourceWorkbook: sheetWorkbookSchema.optional(),
  onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
  overwrite: z.boolean().optional(),
type UpsertInput = z.infer<typeof upsertInput>;
/** Capture the anchor cell's format for a slice-12 `fromRange` upsert. */
function formatFromRange(input: UpsertInput) {
  if (!input.fromRange) return undefined;
  const parsed = parseA1Range(input.fromRange);
  if (!parsed) throw new Error(`Invalid range: ${input.fromRange}`);
  const sheet = input.sheetName
    ? Object.values(input.workbook.sheets).find((s) => s.name === input.sheetName)
    : input.workbook.sheets[input.workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${input.sheetName ?? '(first)'}`);
  const anchor = sheet.cellData[String(parsed.startRow)]?.[String(parsed.startColumn)];
  return cellStyleFormatFromCellStyle(resolveCellStyle(input.workbook, anchor));
}
function upsert(input: UpsertInput) {
  return upsertCellStyle(input.workbook, {
    name: input.name,
    format: input.format ?? input.patch ?? formatFromRange(input),
    protection: input.protection,
    category: input.category,
    sourceName: input.sourceName,
  });
function merge(input: z.infer<typeof mergeInput>) {
  const source = input.source ?? input.sourceWorkbook;
  if (!source) throw new Error('mergeCellStyles requires a source workbook');
  return mergeCellStyles(input.workbook, {
    source,
    sourceWorkbook: source,
    onConflict: input.onConflict,
    overwrite: input.overwrite,

  workbook: sheetWorkbookSchema,
});

export const sheetCellStyleProcedures = {
  cellStyleCatalogue: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema.optional() }).optional())
    .query(({ input }) => cellStyleCatalogue(input?.workbook)),
  cellStyleFromSelection: protectedProcedure
  applyNamedCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        name: z.string().trim().min(1).max(255),
        protection: z
          .object({ locked: z.boolean().optional(), hidden: z.boolean().optional() })
          .optional(),
      }),
    )
    .mutation(({ input }) => cellStyleFromSelection(input.workbook, input)),
  applyCellStyle: protectedProcedure
    .input(applyInput)
    .mutation(({ input }) => applyCellStyle(input.workbook, input)),
  applyNamedCellStyle: protectedProcedure
  upsertCellStyle: protectedProcedure.input(upsertInput).mutation(({ input }) => upsert(input)),
  upsertNamedCellStyle: protectedProcedure
    .input(upsertInput)
    .mutation(({ input }) => upsert(input)),
  duplicateCellStyle: protectedProcedure
        ...workbookInput,
        sourceName: z.string().min(1).max(255).optional(),
        styleName: z.string().min(1).max(255).optional(),
        name: z.string().min(1).max(255).optional(),
        newName: z.string().min(1).max(255).optional(),
    .mutation(({ input }) => {
      const sourceName = input.sourceName ?? input.styleName;
      if (!sourceName) throw new Error('duplicateCellStyle requires a source style name');
      return duplicateCellStyle(input.workbook, {
        sourceName,
        name: input.name ?? input.newName,
      });
    }),
  deleteCellStyle: protectedProcedure
      const name = input.name ?? input.styleName;
      if (!name) throw new Error('deleteCellStyle requires a style name');
      return deleteCellStyle(input.workbook, { name });
  deleteNamedCellStyle: protectedProcedure
    .input(z.object({ ...workbookInput, name: z.string().min(1).max(255) }))
  upsertCellStyle: protectedProcedure
        name: z.string().min(1).max(255),
        format: sheetFormatPatchSchema,
        protection: protectionSchema.optional(),
        category: z.string().max(64).optional(),
    .mutation(({ input }) => upsertCellStyle(input.workbook, input)),
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        name: z.string().min(1).max(255),
        format: sheetFormatPatchSchema.optional(),
        protection: protectionSchema.optional(),
        category: z.string().max(64).optional(),
      }),
    )
    .mutation(({ input }) => upsertCellStyle(input.workbook, input)),
  duplicateNamedCellStyle: protectedProcedure
        sourceName: z.string().min(1).max(255),
    .mutation(({ input }) => duplicateCellStyle(input.workbook, input)),
    .input(z.object({ workbook: sheetWorkbookSchema, name: z.string().min(1).max(255) }))
    .mutation(({ input }) => deleteCellStyle(input.workbook, input)),
        ...rangeInput,
        name: z.string().min(1).max(255),
        protection: protectionSchema.optional(),
  mergeCellStyles: protectedProcedure.input(mergeInput).mutation(({ input }) => merge(input)),
  mergeNamedCellStyles: protectedProcedure.input(mergeInput).mutation(({ input }) => merge(input)),
      }),
    )
    .mutation(({ input }) => cellStyleFromSelection(input.workbook, input)),
        format: sheetCellStyleFormatSchema.optional(),
        sourceName: z.string().min(1).max(255).optional(),
  duplicateCellStyle: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        name: z.string().min(1).max(255).optional(),
  deleteCellStyle: protectedProcedure
  deleteNamedCellStyle: protectedProcedure
        styleName: z.string().min(1).max(255).optional(),
        newName: z.string().min(1).max(255).optional(),
    .mutation(({ input }) =>
      duplicateCellStyle(input.workbook, {
        sourceName: input.sourceName ?? input.styleName ?? '',
        name: input.name ?? input.newName,
    ),
  cellStyleFromSelection: protectedProcedure
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
  mergeCellStyles: protectedProcedure
        sourceWorkbook: sheetWorkbookSchema,
        onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
    .mutation(({ input }) =>
      mergeCellStyles(input.workbook, {
        source: input.sourceWorkbook,
        onConflict: input.onConflict,
    ),
        name: z.string().min(1).max(255),
        protection: protectionSchema.optional(),
      }),
    )
    .mutation(({ input }) => cellStyleFromSelection(input.workbook, input)),
  mergeNamedCellStyles: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        source: sheetWorkbookSchema.optional(),
        sourceWorkbook: sheetWorkbookSchema.optional(),
        onConflict: z.enum(['skip', 'overwrite', 'rename']).optional(),
        source: sheetWorkbookSchema,
      }),
    )
    .mutation(({ input }) => mergeCellStyles(input.workbook, input)),
};
