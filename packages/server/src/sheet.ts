import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { advancedFilter } from '@dockflow/client/lib/advanced-filter';
import { applyFilter } from '@dockflow/client/lib/apply-filter';
import { autoSum } from '@dockflow/client/lib/auto-sum';
import { checkAccessibility } from '@dockflow/client/lib/check-accessibility';
import { checkCompatibility } from '@dockflow/client/lib/check-compatibility';
import { clearFilter } from '@dockflow/client/lib/clear-filter';
import { copyCells } from '@dockflow/client/lib/copy-cells';
import { cutCells } from '@dockflow/client/lib/cut-cells';
import { fillRange } from '@dockflow/client/lib/fill-range';
import { filterValues } from '@dockflow/client/lib/filter-values';
import { findInWorkbook } from '@dockflow/client/lib/find-in-workbook';
import { goToSpecial } from '@dockflow/client/lib/go-to-special';
import { inspectWorkbook } from '@dockflow/client/lib/inspect-workbook';
import { pasteCells } from '@dockflow/client/lib/paste-cells';
import { removeDuplicates } from '@dockflow/client/lib/remove-duplicates';
import { removePersonalInfo } from '@dockflow/client/lib/remove-personal-info';
import { replaceInWorkbook } from '@dockflow/client/lib/replace-in-workbook';
import { resolveGoTo } from '@dockflow/client/lib/resolve-go-to';
import { seriesFill } from '@dockflow/client/lib/series-fill';
import { setAutoFilter } from '@dockflow/client/lib/set-auto-filter';
import { sortRange } from '@dockflow/client/lib/sort-range';
import { textToColumns } from '@dockflow/client/lib/text-to-columns';
import { validateCustomProperties } from '@dockflow/client/lib/validate-custom-properties';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  SHEET_FUNCTION_CATEGORIES,
  searchSheetFunctions,
} from '@dockflow/plugin-sheet/functions/sheet-function-catalogue';
import {
  blankWorkbook,
  sheetCellSchema,
  sheetWorkbookSchema,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import type { AuditOutboxTx } from './audit-outbox';
import { creatorKeysetPage } from './creator-keyset-page';
import { CREATOR_PAGE_DEFAULT, creatorListInput } from './creator-list-input';
import { creatorListWhere } from './creator-list-where';
import { sheetWorkbooks } from './db/schema';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { decodeCreatorCursor } from './decode-creator-cursor';
import { delimitedToWorkbook } from './delimited-to-workbook';
import { evaluateConditionalFormats } from './evaluate-conditional-formats';
import { evaluateDataValidations } from './evaluate-data-validations';
import { type SheetWorkbookLike, syncSheetSubtype } from './node-subtypes';
import { ensurePersonalWorkspaceId } from './personal-workspace';
import { hostProcedure, protectedProcedure, t } from './procedure';
import { replaceSearchChunks } from './replace-search-chunks';
import { requireDb } from './require-db';
import { resolveWorkspacePath } from './resolve-workspace-path';
import { MAX_XLSX_BYTES } from './sheet/sheet-inputs';
import { sheetAuditProcedures } from './sheet-audit-procedures';
import { calculateWorkbook, withComputedValues } from './sheet-calc';
import { sheetCalculationProcedures } from './sheet-calculation-procedures';
import { sheetCellStyleProcedures } from './sheet-cell-style-procedures';
import { sheetChartsProcedures } from './sheet-charts-procedures';
import { sheetForecastProcedures } from './sheet-forecast-procedures';
import { sheetFormatProcedures } from './sheet-format-procedures';
import { sheetLinksProcedures } from './sheet-links-procedures';
import { sheetOutlineProcedures } from './sheet-outline-procedures';
import { sheetPageSetupProcedures } from './sheet-page-setup-procedures';
import { sheetReviewProcedures } from './sheet-review-procedures';
import { sheetStructureProcedures } from './sheet-structure-procedures';
import { sheetStylesProcedures } from './sheet-styles-procedures';
import { sheetTablesProcedures } from './sheet-tables-procedures';
import { SHEET_TEMPLATES } from './sheet-templates';
import { workbookStatistics } from './sheet-templates-workbook-statistics';
import { sheetThemesProcedures } from './sheet-themes-procedures';
import { sheetViewProcedures } from './sheet-view-procedures';
import { sheetWhatIfProcedures } from './sheet-what-if-procedures';
import { workbookToXlsx, xlsxToWorkbook } from './sheet-xlsx';
import { syncNodeIdentity } from './sync-node-identity';
import { trashNodeIdentity } from './trash-node-identity';
import { workbookFromTemplate } from './workbook-from-template';
import { workbookToDelimited } from './workbook-to-delimited';

const nameInput = z.string().trim().min(1).max(300);

function toClient(row: typeof sheetWorkbooks.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    workbook: sheetWorkbookSchema.parse(row.workbook),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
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

/** Save-transaction tail: node identity + subtype projection + search. */
async function syncSheetSave(
  tx: AuditOutboxTx,
  input: {
    userId: string;
    workspaceId: string;
    workbookId: number;
    name: string;
    workbook: SheetWorkbookLike;
  },
) {
  const nodeId = await syncNodeIdentity(tx, {
    ownerId: input.userId,
    workspaceId: input.workspaceId,
    kind: 'sheet',
    sourceId: input.workbookId,
    name: input.name,
  });
  await tx.update(sheetWorkbooks).set({ nodeId }).where(eq(sheetWorkbooks.id, input.workbookId));
  const subtype = await syncSheetSubtype(tx, {
    nodeId,
    workspaceId: input.workspaceId,
    sheetWorkbookId: input.workbookId,
    workbook: input.workbook,
  });
  await replaceSearchChunks(tx, {
    userId: input.userId,
    nodeId,
    workspaceId: input.workspaceId,
    title: input.name,
    body: subtype.searchBody,
  });
  return nodeId;
}

function assertXlsxPath(rel: string) {
  if (!/\.xlsx$/i.test(rel)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only .xlsx files are supported' });
  }
}

/**
 * Sheet workbooks (.agents/plans/sheet-app.md). Calculation and xlsx
 * conversion run here on the server; every procedure is an MCP tool
 * automatically (dockflow_sheet_*).
 */
export const sheetRouter = t.router({
  // Keyset page (§22): (updated_at, id) desc, trashed
  // identity rows anti-joined in SQL before paging,
  // { items, nextCursor }; the panel walks every page.
  list: protectedProcedure.input(creatorListInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    const limit = input?.limit ?? CREATOR_PAGE_DEFAULT;
    const rows = await db
      .select({
        id: sheetWorkbooks.id,
        name: sheetWorkbooks.name,
        createdAt: sheetWorkbooks.createdAt,
        updatedAt: sheetWorkbooks.updatedAt,
      })
      .from(sheetWorkbooks)
      .where(
        creatorListWhere({
          userId: sheetWorkbooks.userId,
          updatedAt: sheetWorkbooks.updatedAt,
          id: sheetWorkbooks.id,
          ownerId: ctx.session.user.id,
          kind: 'sheet',
          cursor: decodeCreatorCursor(input?.cursor),
        }),
      )
      .orderBy(desc(sheetWorkbooks.updatedAt), desc(sheetWorkbooks.id))
      .limit(limit + 1);
    const page = creatorKeysetPage(rows, limit);
    return {
      items: page.items.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      nextCursor: page.nextCursor,
    };
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => toClient(await ownedWorkbook(ctx.session.user.id, input.id))),
  create: protectedProcedure
    .input(z.object({ name: nameInput, workbook: sheetWorkbookSchema.optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const workbook = input.workbook ?? blankWorkbook(input.name);
      const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(sheetWorkbooks)
          .values({ userId: ctx.session.user.id, workspaceId, name: input.name, workbook })
          .returning();
        if (!inserted) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await syncSheetSave(tx, {
          userId: ctx.session.user.id,
          workspaceId,
          workbookId: inserted.id,
          name: inserted.name,
          workbook,
        });
        return inserted;
      });
      return toClient(row);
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
      const currentWorkbook = sheetWorkbookSchema.parse(current.workbook);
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
      const workspaceId =
        current.workspaceId ?? (await ensurePersonalWorkspaceId(db, ctx.session.user.id));
      const row = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(sheetWorkbooks)
          .set({
            name: input.name ?? current.name,
            workbook: input.workbook ?? current.workbook,
            workspaceId,
            updatedAt: new Date(),
          })
          .where(eq(sheetWorkbooks.id, input.id))
          .returning();
        if (!updated) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await syncSheetSave(tx, {
          userId: ctx.session.user.id,
          workspaceId,
          workbookId: updated.id,
          name: updated.name,
          workbook: sheetWorkbookSchema.parse(updated.workbook),
        });
        return updated;
      });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await ownedWorkbook(ctx.session.user.id, input.id);
      // Delete = trash (database.md §11); purge hard-deletes.
      await trashNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'sheet',
        sourceId: row.id,
        name: row.name,
      });
      return { ok: true, trashed: true };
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
      const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
      const row = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(sheetWorkbooks)
          .values({ userId: ctx.session.user.id, workspaceId, name: input.name, workbook })
          .returning();
        if (!inserted) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await syncSheetSave(tx, {
          userId: ctx.session.user.id,
          workspaceId,
          workbookId: inserted.id,
          name: inserted.name,
          workbook,
        });
        return inserted;
      });
      return toClient(row);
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
      const workbook = sheetWorkbookSchema.parse(source.workbook);
      const name = input.name ?? `${source.name} copy`;
      const [row] = await db
        .insert(sheetWorkbooks)
        .values({ userId: ctx.session.user.id, name, workbook: { ...workbook, name } })
        .returning();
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
  /** Function catalogue for Insert Function (.agents/requirements/sheet-functions.md). */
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
  /** Find all (.agents/requirements/sheet-find-replace.md). */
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
  /** Sort & Filter + Data Tools (.agents/requirements/sheet-sort-filter.md). */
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
  /** Clipboard, fill, series, AutoSum (.agents/requirements/sheet-clipboard.md). */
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
  /** Inspect Document report (.agents/requirements/sheet-workbook-file.md). */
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
      const workbook = { ...sheetWorkbookSchema.parse(current.workbook), final: input.final };
      const [row] = await db
        .update(sheetWorkbooks)
        .set({ workbook, updatedAt: new Date() })
        .where(eq(sheetWorkbooks.id, input.id))
        .returning();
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
      return toClient(row!);
    }),
  /** Open a workspace .xlsx file (host access). */
  openFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const { abs, rel } = resolveWorkspacePath(input.path);
      assertXlsxPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch((error: unknown) => {
        ignoreCaughtError(
          'open file in sheet',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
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
