import { nodeComments } from '@dockflow/client/db/node-comments-tags-schema';
import { documents, sheetCells, sheets, sheetTabs } from '@dockflow/client/db/node-subtypes-schema';
import { uuidv7 } from '@dockflow/client/db/uuidv7';
import { and, eq } from 'drizzle-orm';
import type { AuditOutboxTx } from './audit-outbox';
import { documentPlaintext } from './document-plaintext';

/**
 * Node subtype writers (database.md §1, PLAN rows 12–13): the save
 * transaction maintains the 1:1 subtype projection beside the
 * editor-state JSONB cache, so plaintext/word-count and
 * tabs/sparse-cells are queryable truth, never a stale copy.
 * Document comments reconcile into `node_comments` in the same
 * transaction (source='document', keyed by the comment's local id),
 * so comments FK to `nodes.id` like shares/versions/search.
 *
 * Pure planners are exported for unit tests; the sync functions
 * take the caller's transaction (structural type, like
 * `search-projection.ts`) so a rolled-back save leaves no orphan
 * projection.
 */

export interface DocumentCommentInput {
  id: string;
  quote: string;
  text: string;
  author: string;
  createdAt: string;
  resolved: boolean;
}

export function countWords(plaintext: string): number {
  const trimmed = plaintext.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function planDocumentSubtype(input: {
  nodeId: string;
  workspaceId: string;
  documentStateId: number;
  mode: string;
  content: unknown;
  sourceText: string | null;
}) {
  const plaintext = documentPlaintext({ content: input.content, sourceText: input.sourceText });
  return {
    nodeId: input.nodeId,
    workspaceId: input.workspaceId,
    documentStateId: input.documentStateId,
    mode: input.mode,
    plaintext,
    wordCount: countWords(plaintext),
  };
}

interface SheetCellLike {
  v?: string | number | boolean | null | undefined;
  t?: number | undefined;
  f?: string | undefined;
  s?: string | Record<string, unknown> | undefined;
}

interface SheetWorksheetLike {
  id: string;
  name: string;
  hidden?: number | undefined;
  rowCount?: number | undefined;
  columnCount?: number | undefined;
  cellData?: Record<string, Record<string, SheetCellLike>> | undefined;
}

export interface SheetWorkbookLike {
  sheetOrder: string[];
  sheets: Record<string, SheetWorksheetLike>;
}

export interface PlannedSheetTab {
  tabKey: string;
  name: string;
  position: number;
  rowCount: number;
  columnCount: number;
  isHidden: boolean;
}

export interface PlannedSheetCell {
  tabKey: string;
  rowKey: number;
  colKey: number;
  input: string | null;
  valueText: string | null;
  valueNumber: number | null;
  valueBoolean: boolean | null;
  format: unknown;
}

function plannedCell(
  tabKey: string,
  rowKey: number,
  colKey: number,
  cell: SheetCellLike,
): PlannedSheetCell | null {
  const hasFormula = typeof cell.f === 'string' && cell.f.length > 0;
  const value = cell.v ?? null;
  if (!hasFormula && value === null && cell.s === undefined) return null;
  return {
    tabKey,
    rowKey,
    colKey,
    input: hasFormula ? (cell.f as string) : value === null ? null : String(value),
    valueText: typeof value === 'string' ? value : null,
    valueNumber: typeof value === 'number' && Number.isFinite(value) ? value : null,
    valueBoolean: typeof value === 'boolean' ? value : null,
    format: cell.s ?? null,
  };
}

function planSheetTabCells(
  tabKey: string,
  sheet: SheetWorksheetLike,
): { cells: PlannedSheetCell[]; searchParts: string[] } {
  const cells: PlannedSheetCell[] = [];
  const searchParts: string[] = [];
  for (const [rowKeyText, row] of Object.entries(sheet.cellData ?? {})) {
    const rowKey = Number(rowKeyText);
    if (!Number.isInteger(rowKey) || rowKey < 0) continue;
    for (const [colKeyText, cell] of Object.entries(row ?? {})) {
      const colKey = Number(colKeyText);
      if (!Number.isInteger(colKey) || colKey < 0 || !cell) continue;
      const planned = plannedCell(tabKey, rowKey, colKey, cell);
      if (!planned) continue;
      cells.push(planned);
      if (planned.valueText?.trim()) searchParts.push(planned.valueText);
    }
  }
  return { cells, searchParts };
}

/** Workbook snapshot → tab + sparse-cell projection rows (pure). */
export function planSheetProjection(workbook: SheetWorkbookLike): {
  tabs: PlannedSheetTab[];
  cells: PlannedSheetCell[];
  searchBody: string;
} {
  const tabs: PlannedSheetTab[] = [];
  const cells: PlannedSheetCell[] = [];
  const searchParts: string[] = [];
  const sheetOrder = Array.isArray(workbook.sheetOrder) ? workbook.sheetOrder : [];
  const sheetsByKey =
    workbook.sheets && typeof workbook.sheets === 'object' && !Array.isArray(workbook.sheets)
      ? workbook.sheets
      : {};
  const orderedKeys = [
    ...sheetOrder.filter((key) => sheetsByKey[key]),
    ...Object.keys(sheetsByKey).filter((key) => !sheetOrder.includes(key)),
  ];
  orderedKeys.forEach((tabKey, position) => {
    const sheet = sheetsByKey[tabKey] as SheetWorksheetLike;
    tabs.push({
      tabKey,
      name: sheet.name,
      position,
      rowCount: Math.max(1, Math.trunc(sheet.rowCount ?? 1000)),
      columnCount: Math.max(1, Math.trunc(sheet.columnCount ?? 26)),
      isHidden: Boolean(sheet.hidden),
    });
    searchParts.push(sheet.name);
    const projected = planSheetTabCells(tabKey, sheet);
    cells.push(...projected.cells);
    searchParts.push(...projected.searchParts);
  });
  cells.sort(
    (a, b) => a.tabKey.localeCompare(b.tabKey) || a.rowKey - b.rowKey || a.colKey - b.colKey,
  );
  return { tabs, cells, searchBody: searchParts.join('\n').slice(0, 200_000) };
}

type Tx = AuditOutboxTx;

const CELL_BATCH = 500;

export async function syncDocumentSubtype(
  tx: Tx,
  input: {
    nodeId: string;
    workspaceId: string;
    documentStateId: number;
    mode: string;
    content: unknown;
    sourceText: string | null;
    comments: readonly DocumentCommentInput[];
    authorId: string;
    now?: Date;
  },
): Promise<{ plaintext: string; wordCount: number }> {
  const planned = planDocumentSubtype(input);
  const now = input.now ?? new Date();
  await tx
    .insert(documents)
    .values({ ...planned, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: documents.nodeId,
      set: {
        workspaceId: planned.workspaceId,
        documentStateId: planned.documentStateId,
        mode: planned.mode,
        plaintext: planned.plaintext,
        wordCount: planned.wordCount,
        updatedAt: now,
      },
    });
  await reconcileNodeComments(tx, {
    nodeId: input.nodeId,
    workspaceId: input.workspaceId,
    source: 'document',
    authorId: input.authorId,
    comments: input.comments,
    now,
  });
  return { plaintext: planned.plaintext, wordCount: planned.wordCount };
}

/**
 * Projected comments are a full replace per (node, source): the
 * editor state is the authoring surface, `node_comments` is the
 * FK-carrying projection every kind shares. Direct node comments
 * (source='node') are untouched.
 */
export async function reconcileNodeComments(
  tx: Tx,
  input: {
    nodeId: string;
    workspaceId: string;
    source: 'document' | 'sheet';
    authorId: string;
    comments: readonly DocumentCommentInput[];
    now?: Date;
  },
): Promise<number> {
  const now = input.now ?? new Date();
  await tx
    .delete(nodeComments)
    .where(and(eq(nodeComments.nodeId, input.nodeId), eq(nodeComments.source, input.source)));
  const rows = input.comments
    .filter((comment) => comment.text.trim().length > 0)
    .map((comment) => {
      const created = new Date(comment.createdAt);
      return {
        nodeId: input.nodeId,
        workspaceId: input.workspaceId,
        authorId: input.authorId,
        authorName: comment.author ?? '',
        body: comment.text,
        quote: comment.quote ?? '',
        source: input.source,
        sourceKey: comment.id || null,
        resolvedAt: comment.resolved ? now : null,
        createdAt: Number.isNaN(created.getTime()) ? now : created,
        updatedAt: now,
      };
    });
  // Duplicate local ids in one payload: keep the last, the unique
  // (node, source, source_key) index must not fail the save.
  const deduped = [...new Map(rows.map((row) => [row.sourceKey ?? row.body, row])).values()];
  if (deduped.length > 0) await tx.insert(nodeComments).values(deduped);
  return deduped.length;
}

export async function syncSheetSubtype(
  tx: Tx,
  input: {
    nodeId: string;
    workspaceId: string;
    sheetWorkbookId: number;
    workbook: SheetWorkbookLike;
    now?: Date;
  },
): Promise<{ tabCount: number; cellCount: number; searchBody: string }> {
  const planned = planSheetProjection(input.workbook);
  const now = input.now ?? new Date();
  await tx
    .insert(sheets)
    .values({
      nodeId: input.nodeId,
      workspaceId: input.workspaceId,
      sheetWorkbookId: input.sheetWorkbookId,
      tabCount: planned.tabs.length,
      cellCount: planned.cells.length,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: sheets.nodeId,
      set: {
        workspaceId: input.workspaceId,
        sheetWorkbookId: input.sheetWorkbookId,
        tabCount: planned.tabs.length,
        cellCount: planned.cells.length,
        updatedAt: now,
      },
    });
  // Full replace: tabs cascade their cells, so one delete clears
  // the old projection before the new tabs/cells land.
  await tx.delete(sheetTabs).where(eq(sheetTabs.sheetNodeId, input.nodeId));
  const tabIds = new Map<string, string>();
  if (planned.tabs.length > 0) {
    const inserted = await tx
      .insert(sheetTabs)
      .values(
        planned.tabs.map((tab) => ({
          id: uuidv7(),
          sheetNodeId: input.nodeId,
          workspaceId: input.workspaceId,
          ...tab,
          createdAt: now,
          updatedAt: now,
        })),
      )
      .returning({ id: sheetTabs.id, tabKey: sheetTabs.tabKey });
    for (const row of inserted) tabIds.set(row.tabKey, row.id);
  }
  for (let offset = 0; offset < planned.cells.length; offset += CELL_BATCH) {
    await tx.insert(sheetCells).values(
      planned.cells.slice(offset, offset + CELL_BATCH).map((cell) => ({
        tabId: tabIds.get(cell.tabKey) as string,
        sheetNodeId: input.nodeId,
        workspaceId: input.workspaceId,
        rowKey: cell.rowKey,
        colKey: cell.colKey,
        input: cell.input,
        valueText: cell.valueText,
        valueNumber: cell.valueNumber,
        valueBoolean: cell.valueBoolean,
        format: cell.format,
        createdAt: now,
        updatedAt: now,
      })),
    );
  }
  return {
    tabCount: planned.tabs.length,
    cellCount: planned.cells.length,
    searchBody: planned.searchBody,
  };
}
