import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { sheetWorkbooks } from '@dockflow/client/db/schema';
import {
  autoSum,
  copyCells,
  cutCells,
  fillRange,
  pasteCells,
  seriesFill,
} from '@dockflow/client/lib/sheet-clipboard';
import {
  findInWorkbook,
  goToSpecial,
  replaceInWorkbook,
  resolveGoTo,
} from '@dockflow/client/lib/sheet-find-replace';
import {
  SHEET_FUNCTION_CATEGORIES,
  searchSheetFunctions,
} from '@dockflow/client/lib/sheet-function-catalogue';
import {
  blankWorkbook,
  sheetCellSchema,
  sheetWorkbookSchema,
} from '@dockflow/client/lib/sheet-model';
import {
  advancedFilter,
  applyFilter,
  clearFilter,
  filterValues,
  removeDuplicates,
  setAutoFilter,
  sortRange,
  textToColumns,
} from '@dockflow/client/lib/sheet-sort-filter';
import {
  checkAccessibility,
  checkCompatibility,
  inspectWorkbook,
  removePersonalInfo,
  validateCustomProperties,
} from '@dockflow/client/lib/sheet-workbook-file';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { readValidatedPayload } from './db/read-validated-payload';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { removeNodeIdentity, syncNodeIdentity } from './nodes-writer';
import { hostProcedure, protectedProcedure, requireDb, t } from './procedure';
import { replaceSearchChunks } from './search-projection';
import { MAX_XLSX_BYTES } from './sheet/sheet-inputs';
import { sheetAuditProcedures } from './sheet-audit-procedures';
import { calculateWorkbook, withComputedValues } from './sheet-calc';
import { sheetCalculationProcedures } from './sheet-calculation-procedures';
import { sheetCellStyleProcedures } from './sheet-cell-style-procedures';
import { sheetCellText } from './sheet-cell-text';
import { sheetChartsProcedures } from './sheet-charts-procedures';
import { delimitedToWorkbook, workbookToDelimited } from './sheet-csv';
import { sheetForecastProcedures } from './sheet-forecast-procedures';
import { sheetFormatProcedures } from './sheet-format-procedures';
import { sheetLinksProcedures } from './sheet-links-procedures';
import { sheetOutlineProcedures } from './sheet-outline-procedures';
import { sheetPageSetupProcedures } from './sheet-page-setup-procedures';
import { sheetReviewProcedures } from './sheet-review-procedures';
import { evaluateConditionalFormats, evaluateDataValidations } from './sheet-rules';
import { sheetStructureProcedures } from './sheet-structure-procedures';
import { sheetStylesProcedures } from './sheet-styles-procedures';
import { sheetTablesProcedures } from './sheet-tables-procedures';
import { SHEET_TEMPLATES, workbookFromTemplate, workbookStatistics } from './sheet-templates';
import { sheetThemesProcedures } from './sheet-themes-procedures';
import { sheetViewProcedures } from './sheet-view-procedures';
import { sheetWhatIfProcedures } from './sheet-what-if-procedures';
import { workbookToXlsx, xlsxToWorkbook } from './sheet-xlsx';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

const nameInput = z.string().trim().min(1).max(300);

function toClient(row: typeof sheetWorkbooks.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    // Zod validation on read (database.md §3): stored workbook must
    // satisfy the write-path schema at its stored schema_version.
    workbook: readValidatedPayload(
      'sheet_workbooks',
      row.schemaVersion,
      row.workbook,
      sheetWorkbookSchema,
    ),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Promote sheet cells into the search projection (database.md §3) so
 * cell contents are queryable via search/MCP, not only inside the
 * workbook JSONB. Idempotent delete-then-insert; called after every
 * workbook write below. A projection failure surfaces as a mutation
 * error — the workbook row is saved and a retry re-projects.
 */
async function projectSheetWorkbook(
  userId: string,
  row: typeof sheetWorkbooks.$inferSelect,
): Promise<void> {
  const workbook = readValidatedPayload(
    'sheet_workbooks',
    row.schemaVersion,
    row.workbook,
    sheetWorkbookSchema,
  );
  await replaceSearchChunks(requireDb() as never, {
    userId,
    entityType: 'sheet',
    entityId: String(row.id),
    title: row.name,
    body: sheetCellText(workbook),
  });
}

async function ownedWorkbook(userId: string, id: number) {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(sheetWorkbooks)
    .where(and(eq(sheetWorkbooks.id, id), eq(sheetWorkbooks.userId, userId)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Workbook not found' });
  return row;
}

function assertXlsxPath(rel: string) {
  if (!/\.xlsx$/i.test(rel)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only .xlsx files are supported' });
  }
}

/**
 * Sheet workbooks (.agents/notes/plans/sheet-app.md). Calculation and xlsx
 * conversion run here on the server; every procedure is an MCP tool
 * automatically (dockflow_sheet_*).
 */
export const sheetRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select({
        id: sheetWorkbooks.id,
        name: sheetWorkbooks.name,
        createdAt: sheetWorkbooks.createdAt,
        updatedAt: sheetWorkbooks.updatedAt,
      })
      .from(sheetWorkbooks)
      .where(eq(sheetWorkbooks.userId, ctx.session.user.id))
      .orderBy(desc(sheetWorkbooks.updatedAt));
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => toClient(await ownedWorkbook(ctx.session.user.id, input.id))),
  create: protectedProcedure
    .input(z.object({ name: nameInput, workbook: sheetWorkbookSchema.optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const workbook = input.workbook ?? blankWorkbook(input.name);
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name: input.name, workbook })
        .returning();
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'sheet',
        sourceId: row!.id,
        name: row!.name,
      });
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: nameInput.optional(),
        workbook: sheetWorkbookSchema.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const current = await ownedWorkbook(ctx.session.user.id, input.id);
      if (input.baseUpdatedAt) assertWriteBaseCurrent(input.baseUpdatedAt, current.updatedAt);
      const currentWorkbook = readValidatedPayload(
        'sheet_workbooks',
        current.schemaVersion,
        current.workbook,
        sheetWorkbookSchema,
      );
      if (currentWorkbook.final && input.workbook?.final !== false)
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Workbook is marked as final (read-only). Clear final status to edit.',
        });
      if (input.workbook) {
        const check = validateCustomProperties(input.workbook.customProperties);
        if (!check.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: check.error });
        input.workbook = { ...input.workbook, customProperties: check.properties };
      }
      const [row] = await db
        .update(sheetWorkbooks)
        .set({
          name: input.name ?? current.name,
          workbook: input.workbook ?? current.workbook,
          updatedAt: new Date(),
        })
        .where(eq(sheetWorkbooks.id, input.id))
        .returning();
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'sheet',
        sourceId: row!.id,
        name: row!.name,
      });
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await ownedWorkbook(ctx.session.user.id, input.id);
      await db.delete(sheetWorkbooks).where(eq(sheetWorkbooks.id, input.id));
      await replaceSearchChunks(db as never, {
        userId: ctx.session.user.id,
        entityType: 'sheet',
        entityId: String(input.id),
        title: '',
        body: '',
      });
      await removeNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'sheet',
        sourceId: input.id,
      });
      return { ok: true };
    }),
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
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
    }),
  exportXlsx: protectedProcedure
    .input(
      z.object({
        id: z.number().int().optional(),
        workbook: sheetWorkbookSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const workbook =
        input.workbook ??
        (input.id !== undefined
          ? sheetWorkbookSchema.parse((await ownedWorkbook(ctx.session.user.id, input.id)).workbook)
          : null);
      if (!workbook)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or workbook required' });
      const bytes = await workbookToXlsx(workbook);
      return {
        name: `${workbook.name.replace(/[^\w.-]+/g, '_')}.xlsx`,
        dataBase64: bytes.toString('base64'),
        bytes: bytes.length,
      };
    }),

  duplicate: protectedProcedure
    .input(z.object({ id: z.number().int(), name: nameInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const source = await ownedWorkbook(ctx.session.user.id, input.id);
      const workbook = readValidatedPayload(
        'sheet_workbooks',
        source.schemaVersion,
        source.workbook,
        sheetWorkbookSchema,
      );
      const name = input.name ?? `${source.name} copy`;
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name, workbook: { ...workbook, name } })
        .returning();
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
    }),
  templates: protectedProcedure.query(() => SHEET_TEMPLATES),
  createFromTemplate: protectedProcedure
    .input(z.object({ templateId: z.string().min(1).max(64), name: nameInput.optional() }))
    .mutation(async ({ ctx, input }) => {
      let workbook: ReturnType<typeof workbookFromTemplate>;
      try {
        workbook = workbookFromTemplate(input.templateId);
      } catch {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Unknown template: ${input.templateId}`,
        });
      }
      const name = input.name ?? workbook.name;
      const db = requireDb();
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name, workbook: { ...workbook, name } })
        .returning();
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
    }),
  statistics: protectedProcedure
    .input(z.object({ id: z.number().int().optional(), workbook: sheetWorkbookSchema.optional() }))
    .query(async ({ ctx, input }) => {
      const workbook =
        input.workbook ??
        (input.id !== undefined
          ? sheetWorkbookSchema.parse((await ownedWorkbook(ctx.session.user.id, input.id)).workbook)
          : null);
      if (!workbook)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or workbook required' });
      return workbookStatistics(workbook);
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
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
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
      const workbook =
        input.workbook ??
        (input.id !== undefined
          ? sheetWorkbookSchema.parse((await ownedWorkbook(ctx.session.user.id, input.id)).workbook)
          : null);
      if (!workbook)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or workbook required' });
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
  /** Function catalogue for Insert Function (.agents/notes/plans/sheet-functions.md). */
  functionCatalogue: protectedProcedure
    .input(
      z.object({
        query: z.string().max(200).optional(),
        category: z.string().max(100).optional(),
      }),
    )
    .query(({ input }) => ({
      categories: [...SHEET_FUNCTION_CATEGORIES],
      functions: searchSheetFunctions(input.query ?? '', input.category),
    })),
  /** Find all (.agents/notes/plans/sheet-find-replace.md). */
  find: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        query: z.string().max(512),
        matchCase: z.boolean().default(false),
        entireCell: z.boolean().default(false),
        lookIn: z.enum(['values', 'formulas']).default('values'),
        sheetName: z.string().max(255).optional(),
        searchBy: z.enum(['rows', 'columns']).default('rows'),
      }),
    )
    .mutation(({ input }) => ({ hits: findInWorkbook(input.workbook, input) })),
  replace: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        query: z.string().max(512),
        replacement: z.string().max(8192),
        matchCase: z.boolean().default(false),
        entireCell: z.boolean().default(false),
        lookIn: z.enum(['values', 'formulas']).default('values'),
        sheetName: z.string().max(255).optional(),
        onlyRef: z.string().max(512).optional(),
      }),
    )
    .mutation(({ input }) => replaceInWorkbook(input.workbook, input)),
  goTo: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema, target: z.string().min(1).max(512) }))
    .mutation(({ input }) => ({ target: resolveGoTo(input.workbook, input.target) })),
  goToSpecial: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        kind: z.enum([
          'constants',
          'formulas',
          'blanks',
          'lastCell',
          'currentRegion',
          'rowDifferences',
          'columnDifferences',
          'precedents',
          'dependents',
          'conditionalFormats',
          'dataValidation',
        ]),
        sheetName: z.string().max(255).optional(),
        ref: z.string().max(64).optional(),
        types: z
          .array(z.enum(['number', 'text', 'logical', 'error']))
          .max(4)
          .optional(),
      }),
    )
    .mutation(({ input }) => goToSpecial(input.workbook, input)),
  /** Sort & Filter + Data Tools (.agents/notes/plans/sheet-sort-filter.md). */
  sort: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        levels: z
          .array(
            z.object({
              index: z.number().int().min(0).max(16383),
              order: z.enum(['asc', 'desc']).optional(),
              sortBy: z.enum(['values', 'cellColor', 'fontColor']).optional(),
              customList: z
                .union([z.string().max(64), z.array(z.string().max(255)).max(256)])
                .optional(),
              color: z.string().max(32).optional(),
            }),
          )
          .min(1)
          .max(64),
        hasHeaders: z.boolean().default(false),
        caseSensitive: z.boolean().default(false),
        orientation: z.enum(['topToBottom', 'leftToRight']).default('topToBottom'),
      }),
    )
    .mutation(({ input }) => sortRange(input.workbook, input)),
  autoFilter: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => setAutoFilter(input.workbook, input)),
  applyFilter: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        criteria: z.object({
          column: z.number().int().min(0).max(16383),
          kind: z.enum([
            'values',
            'contains',
            'beginsWith',
            'endsWith',
            'equals',
            'notEquals',
            'greaterThan',
            'lessThan',
            'between',
            'top10',
            'aboveAverage',
            'belowAverage',
            'blanks',
            'nonBlanks',
            'cellColor',
          ]),
          values: z
            .array(z.union([z.string().max(512), z.number(), z.boolean()]))
            .max(1000)
            .optional(),
          value: z.union([z.string().max(512), z.number()]).optional(),
          value2: z.number().optional(),
        }),
      }),
    )
    .mutation(({ input }) => applyFilter(input.workbook, input)),
  clearFilter: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        column: z.number().int().min(0).max(16383).optional(),
      }),
    )
    .mutation(({ input }) => clearFilter(input.workbook, input)),
  filterValues: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        column: z.number().int().min(0).max(16383),
      }),
    )
    .mutation(({ input }) => filterValues(input.workbook, input)),
  advancedFilter: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        listRange: z.string().min(1).max(64),
        criteriaRange: z.string().min(1).max(64),
        copyTo: z.string().max(64).optional(),
        uniqueOnly: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => advancedFilter(input.workbook, input)),
  removeDuplicates: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        columns: z.array(z.number().int().min(0).max(16383)).max(256).optional(),
        hasHeaders: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => removeDuplicates(input.workbook, input)),
  textToColumns: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        delimiters: z.array(z.string().min(1).max(4)).max(8).optional(),
        widths: z.array(z.number().int().min(1).max(1024)).max(256).optional(),
        qualifier: z.string().max(4).optional(),
        destination: z.string().max(64).optional(),
        formats: z
          .array(z.enum(['general', 'text', 'skip']))
          .max(256)
          .optional(),
      }),
    )
    .mutation(({ input }) => textToColumns(input.workbook, input)),
  /** Clipboard, fill, series, AutoSum (.agents/notes/plans/sheet-clipboard.md). */
  copy: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => copyCells(input.workbook, input)),
  paste: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        payload: z.object({
          sourceSheet: z.string().max(255),
          sourceRange: z.string().max(64),
          rows: z.number().int().min(1).max(100_001),
          columns: z.number().int().min(1).max(16_384),
          cells: z
            .array(
              z.object({
                row: z.number().int().min(0),
                column: z.number().int().min(0),
                cell: sheetCellSchema,
              }),
            )
            .max(1_000_000),
        }),
        sheetName: z.string().max(255).optional(),
        destination: z.string().min(1).max(64),
        mode: z
          .enum([
            'all',
            'formulas',
            'values',
            'formats',
            'formulasAndNumberFormats',
            'valuesAndNumberFormats',
            'allExceptBorders',
            'link',
          ])
          .default('all'),
        operation: z.enum(['none', 'add', 'subtract', 'multiply', 'divide']).default('none'),
        skipBlanks: z.boolean().default(false),
        transpose: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => pasteCells(input.workbook, input)),
  cut: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        destinationSheet: z.string().max(255).optional(),
        destination: z.string().min(1).max(64),
      }),
    )
    .mutation(({ input }) => cutCells(input.workbook, input)),
  fill: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        direction: z.enum(['down', 'right', 'up', 'left']),
      }),
    )
    .mutation(({ input }) => fillRange(input.workbook, input)),
  series: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        range: z.string().min(1).max(64),
        type: z.enum(['linear', 'growth', 'date']),
        step: z.number().optional(),
        stop: z.number().optional(),
        dateUnit: z.enum(['day', 'weekday', 'month', 'year']).optional(),
      }),
    )
    .mutation(({ input }) => seriesFill(input.workbook, input)),
  autoSum: protectedProcedure
    .input(
      z.object({
        workbook: sheetWorkbookSchema,
        sheetName: z.string().max(255).optional(),
        target: z.string().min(1).max(64),
        fn: z.enum(['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN']).default('SUM'),
      }),
    )
    .mutation(({ input }) => autoSum(input.workbook, input)),
  ...sheetStructureProcedures,
  ...sheetFormatProcedures,
  ...sheetStylesProcedures,
  // Slice-15 named-style procedures (unique to the cell-style
  // procedure group; the shared apply/upsert/duplicate/delete/merge
  // names keep the slice-12 inputs).
  cellStyleCatalogue: sheetCellStyleProcedures.cellStyleCatalogue,
  cellStyleFromSelection: sheetCellStyleProcedures.cellStyleFromSelection,
  // Named-style variants (assignment-tracking engine) alongside the
  // slice-12 names above; duplicate gets its own name because its
  // input ({ sourceName, name }) differs from slice-12 duplicate.
  applyNamedCellStyle: sheetCellStyleProcedures.applyNamedCellStyle,
  upsertNamedCellStyle: sheetCellStyleProcedures.upsertNamedCellStyle,
  duplicateNamedCellStyle: sheetCellStyleProcedures.duplicateCellStyle,
  deleteNamedCellStyle: sheetCellStyleProcedures.deleteNamedCellStyle,
  mergeNamedCellStyles: sheetCellStyleProcedures.mergeNamedCellStyles,
  ...sheetTablesProcedures,
  ...sheetOutlineProcedures,
  ...sheetLinksProcedures,
  ...sheetPageSetupProcedures,
  ...sheetThemesProcedures,
  ...sheetAuditProcedures,
  ...sheetCalculationProcedures,
  // Slices 18/20/21/22/23 (charts, what-if, forecast, review, view):
  // procedure groups whose router spread was lost in merge union.
  ...sheetChartsProcedures,
  ...sheetWhatIfProcedures,
  ...sheetForecastProcedures,
  ...sheetReviewProcedures,
  ...sheetViewProcedures,
  /** Inspect Document report (.agents/notes/plans/sheet-workbook-file.md). */
  inspect: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema }))
    .mutation(({ input }) => ({ findings: inspectWorkbook(input.workbook) })),
  accessibility: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema }))
    .mutation(({ input }) => ({ findings: checkAccessibility(input.workbook) })),
  compatibility: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema }))
    .mutation(({ input }) => ({ findings: checkCompatibility(input.workbook) })),
  removePersonalInfo: protectedProcedure
    .input(z.object({ workbook: sheetWorkbookSchema }))
    .mutation(({ input }) => ({ workbook: removePersonalInfo(input.workbook) })),
  /** Mark as Final on/off for a saved workbook. */
  setFinal: protectedProcedure
    .input(z.object({ id: z.number().int(), final: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const current = await ownedWorkbook(ctx.session.user.id, input.id);
      const workbook = {
        ...readValidatedPayload(
          'sheet_workbooks',
          current.schemaVersion,
          current.workbook,
          sheetWorkbookSchema,
        ),
        final: input.final,
      };
      const [row] = await db
        .update(sheetWorkbooks)
        .set({ workbook, updatedAt: new Date() })
        .where(eq(sheetWorkbooks.id, input.id))
        .returning();
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
    }),
  /** Save As: new saved workbook under a new name; original untouched. */
  saveAs: protectedProcedure
    .input(
      z.object({
        id: z.number().int().optional(),
        workbook: sheetWorkbookSchema.optional(),
        name: nameInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const source =
        input.workbook ??
        (input.id !== undefined
          ? sheetWorkbookSchema.parse((await ownedWorkbook(ctx.session.user.id, input.id)).workbook)
          : null);
      if (!source) throw new TRPCError({ code: 'BAD_REQUEST', message: 'id or workbook required' });
      const check = validateCustomProperties(source.customProperties);
      if (!check.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: check.error });
      const workbook = {
        ...source,
        id: `workbook-${Date.now().toString(36)}`,
        name: input.name,
        customProperties: check.properties,
        final: false,
      };
      const db = requireDb();
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name: input.name, workbook })
        .returning();
      await projectSheetWorkbook(ctx.session.user.id, row!);
      return toClient(row!);
    }),
  /** Open a workspace .xlsx file (host access). */
  openFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      assertXlsxPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch(() => null);
      if (!info?.isFile()) throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${rel}` });
      if (info.size > MAX_XLSX_BYTES) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: `File larger than 64 MB: ${rel}`,
        });
      }
      const name = path.basename(rel).replace(/\.xlsx$/i, '');
      const workbook = withComputedValues(await xlsxToWorkbook(await readFile(abs), name));
      return { path: rel, name, workbook };
    }),
  /** Save a workbook to a workspace .xlsx file (host access). */
  saveFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024), workbook: sheetWorkbookSchema }))
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      assertXlsxPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const bytes = await workbookToXlsx(input.workbook);
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, bytes);
      return { path: rel, bytes: bytes.length };
    }),
});
