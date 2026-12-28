import { z } from 'zod';
import {
  applyCellFormat,
  formatCatalogue,
  mergeCells,
  previewNumberFormat,
  unmergeCells,
} from '../lib/sheet-format';
import { sheetWorkbookSchema } from '../lib/sheet-model';
import { protectedProcedure } from './procedure';

/**
 * Home Font/Alignment/Number formatting procedures (slice 11,
 * docs/plans/sheet-format.md), spread into the sheet router;
 * auto-project as MCP tools.
 */
export const sheetFormatPatchSchema = z.object({
  fontFamily: z.string().max(128).nullable().optional(),
  fontSize: z.number().min(1).max(409).nullable().optional(),
  fontSizeDelta: z.number().int().min(-100).max(100).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z
    .enum(['none', 'single', 'double', 'singleAccounting', 'doubleAccounting'])
    .optional(),
  strikethrough: z.boolean().optional(),
  baseline: z.enum(['normal', 'superscript', 'subscript']).optional(),
  fontColor: z.string().max(16).nullable().optional(),
  fillColor: z.string().max(16).nullable().optional(),
  border: z
    .object({
      preset: z
        .enum([
          'none',
          'bottom',
          'top',
          'left',
          'right',
          'all',
          'outside',
          'thickBox',
          'doubleBottom',
          'inside',
          'insideHorizontal',
          'insideVertical',
        ])
        .optional(),
      style: z
        .enum([
          'thin',
          'hair',
          'dotted',
          'dashed',
          'dashDot',
          'dashDotDot',
          'double',
          'medium',
          'mediumDashed',
          'mediumDashDot',
          'mediumDashDotDot',
          'slantDashDot',
          'thick',
        ])
        .optional(),
      color: z.string().max(16).optional(),
      edges: z
        .object({
          top: z.boolean().optional(),
          right: z.boolean().optional(),
          bottom: z.boolean().optional(),
          left: z.boolean().optional(),
          diagonalDown: z.boolean().optional(),
          diagonalUp: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
  horizontal: z
    .enum(['left', 'center', 'right', 'justify', 'distributed', 'fill', 'centerContinuous'])
    .nullable()
    .optional(),
  vertical: z.enum(['top', 'middle', 'bottom', 'justify', 'distributed']).nullable().optional(),
  wrap: z.boolean().optional(),
  shrinkToFit: z.boolean().optional(),
  indent: z.number().int().min(0).max(250).optional(),
  indentDelta: z.number().int().min(-250).max(250).optional(),
  orientation: z
    .union([z.number().min(-90).max(90), z.literal('vertical')])
    .nullable()
    .optional(),
  textDirection: z.enum(['ltr', 'rtl']).nullable().optional(),
  numberFormat: z.string().max(512).nullable().optional(),
  decimalsDelta: z.number().int().min(-30).max(30).optional(),
  clearFormats: z.boolean().optional(),
});

export const sheetFormatProcedures = {
  format: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        format: sheetFormatPatchSchema,
      }),
    )
    .mutation(({ input }) => applyCellFormat(input.workbook, input)),
  mergeCells: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        mode: z.enum(['center', 'across', 'cells']).optional(),
      }),
    )
    .mutation(({ input }) => mergeCells(input.workbook, input)),
  unmergeCells: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => unmergeCells(input.workbook, input)),
  formatCatalogue: protectedProcedure.query(() => formatCatalogue()),
  numberFormatPreview: protectedProcedure
    .input(
      z.object({
        value: z.union([z.number(), z.string().max(512)]),
        pattern: z.string().min(1).max(512),
      }),
    )
    .query(({ input }) => ({ preview: previewNumberFormat(input.value, input.pattern) })),
};
import { sheetFormatPatchSchema, sheetWorkbookSchema } from '../lib/sheet-model';
