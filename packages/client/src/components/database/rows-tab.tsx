import { formatCount } from '@dockflow/lib/number-format/format-count';
import { exportProgress as exportProgressCalc } from '@dockflow/lib/panel-ux/export-progress';
import { exportScheduleNextRun } from '@dockflow/lib/panel-ux/export-schedule-next-run';
import {
  formatRowCopy,
  ROW_COPY_FORMATS,
  type RowCopyFormat,
} from '@dockflow/lib/panel-ux/format-row-copy';
import { formatRowsExport, type RowsExportFormat } from '@dockflow/lib/panel-ux/format-rows-export';
import { type GridCellPosition, gridCellTarget } from '@dockflow/lib/panel-ux/grid-cell-target';
import { parseExportSchedules } from '@dockflow/lib/panel-ux/parse-export-schedules';
import type { RowFilterCondition } from '@dockflow/lib/panel-ux/row-filter-condition';
import { rowsExportFileName } from '@dockflow/lib/panel-ux/rows-export-file-name';
import { wholeTableExportFileName } from '@dockflow/lib/panel-ux/whole-table-export-file-name';
import type { ConfirmState, Row } from '@dockflow/plugin-database/functions/database-types';
import { draftOf } from '@dockflow/plugin-database/functions/draft-of';
import { formatValue } from '@dockflow/plugin-database/functions/format-value';
import { mutationToast } from '@dockflow/plugin-database/functions/mutation-toast';
import { parseValue } from '@dockflow/plugin-database/functions/parse-value';
import { rowSnapshot } from '@dockflow/plugin-database/functions/row-snapshot';
import { inverseRowValues } from '@dockflow/plugin-database/functions/row-undo';
import { rowsToCsv } from '@dockflow/plugin-database/functions/rows-to-csv';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { flexRender } from '@tanstack/react-table';
import {
  getCoreRowModel,
  type LegacyColumnDef,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import { ArrowUpDown, Download, KeyRound, ListFilter, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  SquarePen,
} from '@/components/AnimatedIcon';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { readClipboardText, registerClipboardProvider, writeClipboardText } from '@/lib/clipboard';
import { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { virtualWindow } from '@/lib/perf/virtual-window';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useContextActions } from '@/lib/use-context-actions';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useToolbarFocus } from '@/lib/use-toolbar-focus';
import { ConfirmDialog } from './confirm-dialog';
import { FilterBuilder } from './filter-builder';
import { RowFormDialog } from './row-form-dialog';
import { useInvalidateDb } from './use-invalidate-db';
import { formatCount } from '@dockflow/lib/number-format/format-count';
import { exportScheduleNextRun } from '@dockflow/lib/panel-ux/export-schedule-next-run';
import { ROW_COPY_FORMATS, type RowCopyFormat, formatRowCopy } from '@dockflow/lib/panel-ux/format-row-copy';
import { type RowsExportFormat, formatRowsExport } from '@dockflow/lib/panel-ux/format-rows-export';
import { exportProgress as exportProgressCalc } from '@dockflow/lib/panel-ux/export-progress';
import { type GridCellPosition, gridCellTarget } from '@dockflow/lib/panel-ux/grid-cell-target';
import { parseExportSchedules } from '@dockflow/lib/panel-ux/parse-export-schedules';
import type { RowFilterCondition } from '@dockflow/lib/panel-ux/row-filter-condition';
import { rowsExportFileName } from '@dockflow/lib/panel-ux/rows-export-file-name';
import { wholeTableExportFileName } from '@dockflow/lib/panel-ux/whole-table-export-file-name';
import { rowSnapshot } from '@dockflow/plugin-database/functions/row-snapshot';

// Row copy in every format (TSV/CSV/JSON/Markdown), shared by the
// clipboard menu, context menu and focused-cell toolbar actions.
function copyRowLabel(format: RowCopyFormat): string {
  return i18n.t(
    {
      tsv: 'panelUx.copyRowTsv',
      csv: 'panelUx.copyRowCsv',
      json: 'panelUx.copyRowJson',
      markdown: 'panelUx.copyRowMarkdown',
    }[format],
  );
}

function copyRow(row: Row, format: RowCopyFormat, columns: readonly string[], table: string) {
  fireAndForget(
    'copy database row',
    writeClipboardText(formatRowCopy(columns, row, format), {
      source: `Database ${table} row`,
    }),
  );
}

function copyRowActions(row: Row, columns: readonly string[], table: string) {
  return ROW_COPY_FORMATS.map((format) => ({
    id: `db.row.copy-${format}`,
    label: copyRowLabel(format),
    onSelect: () => copyRow(row, format, columns, table),
  }));
}

// Download rows as CSV/JSON (grid export, §20 Database); page -1 is
// the whole filtered table.
function exportPage(
  format: RowsExportFormat,
  columns: readonly string[],
  rows: readonly Row[],
  table: string,
  page: number,
) {
  const file = rowsExportFileName(table, page, format);
  const url = URL.createObjectURL(
    new Blob([formatRowsExport(columns, rows, format)], {
      type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = file;
  link.click();
  URL.revokeObjectURL(url);
  toast.success(i18n.t('panelUx.exportPageDone', { count: rows.length, file }));
}

export function RowsTab({
  connectionId,
  schema,
  table,
}: {
  connectionId: number | null;
  schema: string;
  table: string;
}) {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  // useInvalidateDb returns a fresh closure per render; route it through
  // a latest-ref so callbacks below (and the column memo) stay stable.
  const invalidateDb = useInvalidateDb();
  const invalidateRef = useRef(invalidateDb);
  useEffect(() => {
    invalidateRef.current = invalidateDb;
  });
  const invalidate = useCallback(() => invalidateRef.current(), []);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [orderBy, setOrderBy] = useState<string | undefined>(undefined);
  const [orderDir, setOrderDir] = useState<'asc' | 'desc'>('asc');
  const [filter, setFilter] = useState('');
  const [appliedFilter, setAppliedFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [conditions, setConditions] = useState<RowFilterCondition[]>([]);
  const [appliedConditions, setAppliedConditions] = useState<RowFilterCondition[]>([]);
  const [rawWhere, setRawWhere] = useState('');
  const [appliedRawWhere, setAppliedRawWhere] = useState('');
  const [editing, setEditing] = useState<{
    row: Row;
    column: string;
    draft: string;
    position: GridCellPosition;
  } | null>(null);
  const editCancelled = useRef(false);
  const [activeCell, setActiveCell] = useState<GridCellPosition>({ row: 0, column: 0 });
  const [exporting, setExporting] = useState<{
    format: RowsExportFormat;
    fetched: number;
    total: number;
  } | null>(null);
  const exportCancelled = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const [focusedCell, setFocusedCell] = useState<{ row: Row; column: string } | null>(null);
  const [rowForm, setRowForm] = useState<{ mode: 'insert' } | { mode: 'edit'; row: Row } | null>(
    null,
  );
  const [confirm, setConfirmState] = useState<ConfirmState | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const exportCancelRef = useRef(false);
  // Scheduled exports are server-side (PLAN row 55): schedules live
  // in Postgres, the server runner executes them whether or not this
  // table is open, and the latest export downloads from the status
  // line below. Schedules saved by the previous local-only runner
  // migrate to the server once, then the local mirror is cleared.
  const schedulesQuery = useQuery({
    queryKey: trpc.db.exportSchedules.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.db.exportSchedules.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const schedules = schedulesQuery.data ?? [];
  const invalidateSchedules = useCallback(() => {
    fireAndForget(
      'invalidate db export schedules',
      queryClient.invalidateQueries({ queryKey: trpc.db.exportSchedules.queryKey() }),
    );
  }, [queryClient, trpc]);
  const { mutate: setScheduleMutate, mutateAsync: setScheduleAsync } = useMutation(
    trpc.db.setExportSchedule.mutationOptions({
      onSuccess: invalidateSchedules,
      onError: (error) =>
        toast.add({ title: i18n.t('panelUx.exportScheduleFailed'), description: error.message }),
    }),
  );
  const { mutate: removeScheduleMutate } = useMutation(
    trpc.db.removeExportSchedule.mutationOptions({
      onSuccess: invalidateSchedules,
      onError: (error) =>
        toast.add({ title: i18n.t('panelUx.exportScheduleFailed'), description: error.message }),
    }),
  );
  const localSchedulesMigratedRef = useRef(false);
  useEffect(() => {
    if (localSchedulesMigratedRef.current || !schedulesQuery.isSuccess) return;
    localSchedulesMigratedRef.current = true;
    const local = parseExportSchedules(readScopedMirror('dockflow-db-export-schedules'));
    if (local.length === 0) return;
    fireAndForget(
      'migrate local db export schedules',
      (async () => {
        let migrated = true;
        for (const schedule of local) {
          try {
            await setScheduleAsync({
              connectionId: schedule.connectionId,
              schema: schedule.schema,
              table: schedule.table,
              format: schedule.format,
              intervalHours: schedule.intervalHours as 1 | 24 | 168,
            });
          } catch (error) {
            // Keep the local mirror so a later open retries the
            // migration instead of losing the schedule.
            migrated = false;
            toast.add({
              title: i18n.t('panelUx.exportScheduleFailed'),
              description: error instanceof Error ? error.message : String(error),
            });
          }
        }
        if (migrated) removeScopedMirror('dockflow-db-export-schedules');
        invalidateSchedules();
      })(),
    );
  }, [invalidateSchedules, schedulesQuery.isSuccess, setScheduleAsync]);
  const setConfirm = useCallback((next: ConfirmState | null) => {
    if (next && !confirmDestructiveEnabled()) next.run();
    else setConfirmState(next);
  }, []);

  const meta = useQuery(trpc.db.table.queryOptions({ connectionId, schema, table }));
  const rowsQuery = useQuery(
    trpc.db.rows.queryOptions({
      connectionId,
      schema,
      table,
      limit: pageSize,
      offset: page * pageSize,
      orderBy,
      orderDir,
      filter: appliedFilter || undefined,
      conditions: appliedConditions.length > 0 ? appliedConditions : undefined,
      rawWhere: appliedRawWhere || undefined,
    }),
  );

  const { mutate: restoreRowMutate } = useMutation(
    trpc.db.insertRow.mutationOptions(mutationToast('Row restored', invalidate)),
  );
  const { mutate: revertRowMutate } = useMutation(
    trpc.db.updateRow.mutationOptions(mutationToast('Row restored', invalidate)),
  );
  const { mutate: updateRowMutate } = useMutation(
    trpc.db.updateRow.mutationOptions({
      onError: (error) => toast.add({ title: 'Row updated failed', description: error.message }),
    }),
  );
  const { mutate: deleteRowMutate } = useMutation(
    trpc.db.deleteRow.mutationOptions({
      onError: (error) => toast.add({ title: 'Row deleted failed', description: error.message }),
    }),
  );

  const columnsMeta = useMemo(() => meta.data?.columns ?? [], [meta.data]);
  const pkColumns = useMemo(
    () => columnsMeta.filter((column) => column.primaryKey).map((c) => c.name),
    [columnsMeta],
  );
  const hasPk = pkColumns.length > 0;
  const rows = useMemo(() => rowsQuery.data?.rows ?? [], [rowsQuery.data]);
  const total = rowsQuery.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const activeFilterCount =
    appliedConditions.length + (appliedRawWhere ? 1 : 0) + (appliedFilter ? 1 : 0);

  const pkOf = useCallback(
    (row: Row): Row => Object.fromEntries(pkColumns.map((name) => [name, row[name]])),
    [pkColumns],
  );

  const deleteWithUndo = useCallback(
    (row: Row) => {
      const snapshot = rowSnapshot(
        row,
        columnsMeta.map((column) => column.name),
      );
      deleteRowMutate(
        { connectionId, schema, table, pk: pkOf(row) },
        {
          onSuccess: async () => {
            toast.add({
              type: 'success',
              title: 'Row deleted',
              actionProps: {
                children: i18n.t('dataLoss.undo'),
                onClick: () => restoreRowMutate({ connectionId, schema, table, values: snapshot }),
              },
            });
            await invalidate();
          },
        },
      );
    },
    [columnsMeta, connectionId, schema, table, pkOf, deleteRowMutate, restoreRowMutate, invalidate],
  );
  const applyFilters = () => {
    setAppliedFilter(filter);
    setAppliedConditions(conditions.filter((condition) => condition.column));
    setAppliedRawWhere(rawWhere.trim());
    setPage(0);
  };
  const clearAllFilters = () => {
    setFilter('');
    setAppliedFilter('');
    setConditions([]);
    setAppliedConditions([]);
    setRawWhere('');
    setAppliedRawWhere('');
    setPage(0);
  };

  const focusCell = useCallback((position: GridCellPosition) => {
    setActiveCell(position);
    requestAnimationFrame(() => {
      gridRef.current
        ?.querySelector<HTMLElement>(
          `[data-db-cell-row="${position.row}"][data-db-cell-column-index="${position.column}"]`,
        )
        ?.focus();
    });
  }, []);

  const saveCell = useCallback(
    (next?: GridCellPosition) => {
      if (!editing || editCancelled.current) return;
      // Settled: the blur after Enter/Tab/Escape must not save again.
      editCancelled.current = true;
      const column = columnsMeta.find((entry) => entry.name === editing.column);
      if (!column) {
        setEditing(null);
        return;
      }
      const before = editing.row;
      const values = { [editing.column]: parseValue(column, editing.draft, false) };
      updateRowMutate(
        { connectionId, schema, table, pk: pkOf(before), values },
        {
          onSuccess: async () => {
            toast.add({
              type: 'success',
              title: 'Row updated',
              actionProps: {
                children: i18n.t('dataLoss.undo'),
                onClick: () =>
                  revertRowMutate({
                    connectionId,
                    schema,
                    table,
                    pk: pkOf(before),
                    values: inverseRowValues(before, values),
                  }),
              },
            });
            await invalidate();
          },
        },
      );
      const position = editing.position;
      setEditing(null);
      if (next) focusCell(next);
      else if (position) focusCell(position);
    },
    [
      editing,
      columnsMeta,
      connectionId,
      schema,
      table,
      pkOf,
      updateRowMutate,
      revertRowMutate,
      invalidate,
      focusCell,
    ],
  );

  const startEdit = useCallback(
    (row: Row, column: string, position: GridCellPosition, draft?: string) => {
      editCancelled.current = false;
      setActiveCell(position);
      setEditing({ row, column, draft: draft ?? draftOf(row[column]), position });
    },
    [],
  );

  const cancelEdit = useCallback(() => {
    editCancelled.current = true;
    const position = editing?.position;
    setEditing(null);
    if (position) focusCell(position);
  }, [editing, focusCell]);

  // Whole-table export (§20 Database): page through the rows procedure
  // in 500-row chunks with visible progress and cancel, respecting the
  // applied filters/order unless `unfiltered` (scheduled exports).
  const exportWholeTable = useCallback(
    async (format: RowsExportFormat, unfiltered = false): Promise<boolean> => {
      const columns = columnsMeta.map((column) => column.name);
      if (columns.length === 0 || exportProgress) return false;
      exportCancelRef.current = false;
      const parts: string[] = [];
      let done = 0;
      let total = Number.POSITIVE_INFINITY;
      setExportProgress({ done: 0, total: 0 });
      try {
        while (done < total) {
          if (exportCancelRef.current) {
            toast.add({ title: i18n.t('panelUx.exportWholeCancelled', { count: done }) });
            return false;
          }
          const page = await queryClient.fetchQuery(
            trpc.db.rows.queryOptions({
              connectionId,
              schema,
              table,
              limit: 500,
              offset: done,
              orderBy,
              orderDir,
              filter: !unfiltered && appliedFilter ? appliedFilter : undefined,
              conditions:
                !unfiltered && appliedConditions.length > 0 ? appliedConditions : undefined,
              rawWhere: !unfiltered && appliedRawWhere ? appliedRawWhere : undefined,
            }),
          );
          total = page.total;
          if (page.rows.length === 0) break;
          const chunk = formatRowsExport(columns, page.rows, format);
          if (format === 'csv') {
            // Header once: later chunks drop their first line.
            parts.push(done === 0 ? chunk : chunk.slice(chunk.indexOf('\r\n') + 2));
          } else {
            // Stitch JSON arrays without holding every row object.
            const inner = chunk.slice(1, -1).trim();
            if (inner) parts.push(inner);
          }
          done += page.rows.length;
          setExportProgress({ done, total });
        }
        const body = format === 'csv' ? parts.join('\r\n') : `[\n${parts.join(',\n')}\n]`;
        const file = wholeTableExportFileName(table, format);
        const url = URL.createObjectURL(
          new Blob([body], {
            type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
          }),
        );
        const link = document.createElement('a');
        link.href = url;
        link.download = file;
        link.click();
        URL.revokeObjectURL(url);
        toast.success(i18n.t('panelUx.exportWholeDone', { count: done, file }));
        return true;
      } catch (error) {
        toast.add({
          title: i18n.t('panelUx.exportWholeFailed'),
          description: error instanceof Error ? error.message : String(error),
        });
        return false;
      } finally {
        setExportProgress(null);
      }
    },
    [
      columnsMeta,
      exportProgress,
      queryClient,
      trpc,
      connectionId,
      schema,
      table,
      orderBy,
      orderDir,
      appliedFilter,
      appliedConditions,
      appliedRawWhere,
    ],
  );

  const currentSchedule = schedules.find(
    (schedule) =>
      schedule.connectionId === connectionId &&
      schedule.schema === schema &&
      schedule.table === table &&
      schedule.format === 'csv',
  );

  const columns = useMemo<LegacyColumnDef<Row>[]>(
    () => [
      ...columnsMeta.map(
        (column, columnIndex): LegacyColumnDef<Row> => ({
          id: column.name,
          accessorKey: column.name,
          header: () => (
            <Tip content={`${column.type}${column.primaryKey ? ' · primary key' : ''}`}>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="flex items-center gap-1 font-medium hover:text-foreground"
                onClick={() => {
                  if (orderBy === column.name) {
                    setOrderDir(orderDir === 'asc' ? 'desc' : 'asc');
                  } else {
                    setOrderBy(column.name);
                    setOrderDir('asc');
                  }
                  setPage(0);
                }}
              >
                {column.primaryKey ? <KeyRound className="size-3" /> : null}
                {column.name}
                {orderBy === column.name ? (
                  orderDir === 'asc' ? (
                    <ArrowUp className="size-3" />
                  ) : (
                    <ArrowDown className="size-3" />
                  )
                ) : (
                  <ArrowUpDown className="size-3 opacity-40" />
                )}
              </Button>
            </Tip>
          ),
          cell: ({ row }) => {
            const value = row.original[column.name];
            const position = { row: row.index, column: columnIndex };
            const isEditing =
              editing !== null &&
              editing.position.row === row.index &&
              editing.position.column === columnIndex;
            if (isEditing) {
              return (
                <Input
                  autoFocus
                  aria-label={`${table}.${column.name}`}
                  value={editing.draft}
                  onChange={(event) => setEditing({ ...editing, draft: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      saveCell();
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      cancelEdit();
                    } else if (event.key === 'Tab') {
                      event.preventDefault();
                      const target = gridCellTarget(
                        position,
                        rows.length,
                        columnsMeta.length,
                        event.shiftKey ? 'ArrowLeft' : 'ArrowRight',
                      );
                      saveCell(target ?? position);
                    }
                  }}
                  onBlur={() => saveCell()}
                  className="h-7 min-w-32 font-mono text-xs"
                />
              );
            }
            return (
              <Tip content={formatValue(value)}>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  tabIndex={
                    activeCell.row === row.index && activeCell.column === columnIndex ? 0 : -1
                  }
                  aria-label={`${column.name}: ${formatValue(value)}`}
                  data-db-cell-value={value === null ? '' : formatValue(value)}
                  data-db-cell-column={column.name}
                  data-db-cell-column-index={columnIndex}
                  data-db-cell-row={row.index}
                  className={`block max-w-72 truncate text-start font-mono text-xs ${
                    value === null ? 'text-muted-foreground italic' : ''
                  }`}
                  onFocus={() => {
                    setActiveCell(position);
                    setFocusedCell({ row: row.original, column: column.name });
                  }}
                  onClick={() => setFocusedCell({ row: row.original, column: column.name })}
                  onDoubleClick={() => {
                    if (hasPk) startEdit(row.original, column.name, position);
                  }}
                  onKeyDown={(event) => {
                    const target = gridCellTarget(
                      position,
                      rows.length,
                      columnsMeta.length,
                      event.key,
                      {
                        ctrlKey: event.ctrlKey,
                        metaKey: event.metaKey,
                      },
                    );
                    if (target) {
                      event.preventDefault();
                      focusCell(target);
                    } else if ((event.key === 'Enter' || event.key === 'F2') && hasPk) {
                      event.preventDefault();
                      startEdit(row.original, column.name, position);
                    }
                  }}
                >
                  {formatValue(value)}
                </Button>
              </Tip>
            );
          },
        }),
      ),
      {
        id: '__actions',
        header: '',
        cell: ({ row }) => (
          <span className="flex justify-end gap-1">
            <Tip content={hasPk ? 'Edit row' : 'No primary key — edit via SQL'}>
              <Button
                size="icon"
                aria-label="Edit row"
                variant="ghost"
                className="size-7"
                disabled={!hasPk}
                onClick={() => setRowForm({ mode: 'edit', row: row.original })}
              >
                <SquarePen className="size-3.5" />
              </Button>
            </Tip>
            <Tip
              content={hasPk ? 'Delete row' : 'No primary key — delete via SQL'}
              consequence={hasPk ? 'Undo stays available after deleting.' : undefined}
            >
              <Button
                size="icon"
                aria-label="Delete row"
                variant="ghost"
                className="size-7"
                disabled={!hasPk}
                onClick={() =>
                  setConfirm({
                    title: 'Delete row?',
                    description: `Delete the row with ${pkColumns
                      .map((name) => `${name} = ${formatValue(row.original[name])}`)
                      .join(', ')}?`,
                    actionLabel: 'Delete row',
                    cancelLabel: 'Keep row',
                    run: () => deleteWithUndo(row.original),
                  })
                }
              >
                <Trash2 className="size-3.5" />
              </Button>
            </Tip>
          </span>
        ),
      },
    ],
    [
      columnsMeta,
      editing,
      orderBy,
      orderDir,
      pkColumns,
      hasPk,
      saveCell,
      cancelEdit,
      focusCell,
      startEdit,
      activeCell,
      rows.length,
      table,
      deleteWithUndo,
      setConfirm,
    ],
  );

  const grid = useLegacyTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });

  // Long-list virtualisation (UX §10): a 500-row page mounts only the
  // viewport window plus overscan through the shared engine; spacer
  // rows keep the scrollbar and scroll anchor exact. Row pitch is
  // measured from the first mounted row, so density/theme sizing
  // stays in charge. The row being edited always stays mounted.
  const [gridScroll, setGridScroll] = useState({ top: 0, height: 0 });
  const [rowPitch, setRowPitch] = useState(45);
  const scrollFrameRef = useRef(0);
  const virtualised = rows.length > 80;
  const editingIndex = editing
    ? rows.findIndex((row) => pkColumns.every((name) => editing.row[name] === row[name]))
    : -1;
  const win = virtualised
    ? virtualWindow({
        scrollTop: Math.max(0, gridScroll.top - 41),
        viewportHeight: gridScroll.height || 600,
        rowHeight: rowPitch,
        count: rows.length,
        overscan: 8,
      })
    : { start: 0, end: rows.length, offsetTop: 0, totalHeight: rows.length * rowPitch };
  const windowStart = editingIndex >= 0 ? Math.min(win.start, editingIndex) : win.start;
  const windowEnd = editingIndex >= 0 ? Math.max(win.end, editingIndex + 1) : win.end;
  const gridRows = grid.getRowModel().rows;
  const mountedRows = gridRows.slice(windowStart, windowEnd);

  const columnNames = useMemo(() => columnsMeta.map((column) => column.name), [columnsMeta]);

  // Clipboard context for grid cells: copy cell value, paste into cell
  // (opens inline edit with the pasted draft), copy row in any format.
  useEffect(() => {
    // Trigger only: a new page/table starts at the top of its window.
    void [page, pageSize, table, schema, connectionId];
    const element = gridRef.current;
    if (!element) return;
    element.scrollTop = 0;
    setGridScroll({ top: 0, height: element.clientHeight });
    const observer = new ResizeObserver(() =>
      setGridScroll((current) => ({ ...current, height: element.clientHeight })),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [page, pageSize, table, schema, connectionId]);
  useEffect(() => {
    const element = gridRef.current;
    if (!element) return;
    const cellOf = (target: HTMLElement | null) =>
      target?.closest<HTMLElement>('[data-db-cell-value]') ?? null;
    return registerClipboardProvider(element, {
      canCut: () => false,
      canCopy: (target) => Boolean(cellOf(target)),
      canPaste: (target) => hasPk && Boolean(cellOf(target)),
      canSelectAll: () => false,
      copy: async (target) => {
        const cell = cellOf(target);
        if (cell) {
          await writeClipboardText(cell.dataset.dbCellValue ?? '', {
            source: `Database ${table}.${cell.dataset.dbCellColumn ?? ''}`,
          });
        }
      },
      paste: async (target) => {
        const cell = cellOf(target);
        if (!cell || !hasPk) return;
        const text = await readClipboardText();
        if (text === null) return;
        const row = rows[Number(cell.dataset.dbCellRow ?? -1)];
        if (row) {
          startEdit(
            row,
            cell.dataset.dbCellColumn ?? '',
            {
              row: Number(cell.dataset.dbCellRow ?? 0),
              column: Number(cell.dataset.dbCellColumnIndex ?? 0),
            },
            text,
          );
        }
      },
      extraItems: ROW_COPY_FORMATS.map((format) => ({
        id: `db.copy-row-${format}`,
        label: copyRowLabel(format),
        onSelect: () => {
          const active = document.activeElement as HTMLElement | null;
          const cell = cellOf(active);
          const row = rows[Number(cell?.dataset.dbCellRow ?? 0)];
          if (row) copyRow(row, format, columnNames, table);
        },
      })),
    });
  }, [rows, columnNames, hasPk, table, startEdit]);

  useContextActions(['db-cell', 'db-row'], (target) => {
    const row = rows[Number(target.payload.row ?? -1)];
    if (!row) return null;
    const column = target.payload.column ?? '';
    return [
      {
        id: 'db.cell.copy',
        label: 'Copy cell value',
        onSelect: () =>
          void writeClipboardText(target.payload.value ?? '', {
            source: `Database ${table}.${column}`,
          }),
      },
      ...copyRowActions(row, columnNames, table),
      ...(hasPk && column
        ? [
            {
              id: 'db.cell.edit',
              label: 'Edit cell',
              separatorBefore: true,
              onSelect: () =>
                startEdit(row, column, {
                  row: Number(target.payload.row ?? 0),
                  column: Math.max(columnNames.indexOf(column), 0),
                }),
            },
          ]
        : []),
    ];
  });

  // Focused cell = global-toolbar target.
  useToolbarFocus(
    focusedCell
      ? {
          panelId: 'data',
          key: `db-cell:${table}.${focusedCell.column}:${pkColumns
            .map((name) => formatValue(focusedCell.row[name]))
            .join(',')}`,
          type: 'db-cell',
          label: `${table}.${focusedCell.column}`,
          actions: [
            {
              id: 'db.cell.copy',
              label: 'Copy cell value',
              onSelect: () =>
                void writeClipboardText(formatValue(focusedCell.row[focusedCell.column]), {
                  source: `Database ${table}.${focusedCell.column}`,
                }),
            },
            ...copyRowActions(focusedCell.row, columnNames, table),
            ...(hasPk
              ? [
                  {
                    id: 'db.cell.edit',
                    label: 'Edit cell',
                    separatorBefore: true,
                    onSelect: () => startEdit(focusedCell.row, focusedCell.column, activeCell),
                  },
                  {
                    id: 'db.row.edit',
                    label: 'Edit row',
                    onSelect: () => setRowForm({ mode: 'edit', row: focusedCell.row }),
                  },
                  {
                    id: 'db.row.delete',
                    label: 'Delete row',
                    destructive: true,
                    onSelect: () =>
                      setConfirm({
                        title: 'Delete row?',
                        description: `Delete the row with ${pkColumns
                          .map((name) => `${name} = ${formatValue(focusedCell.row[name])}`)
                          .join(', ')}?`,
                        actionLabel: 'Delete row',
                        cancelLabel: 'Keep row',
                        run: () => deleteWithUndo(focusedCell.row),
                      }),
                  },
                ]
              : []),
          ],
        }
      : null,
  );

  // Whole filtered table export: page through the rows query in
  // chunks with determinate progress and a cancel, honouring the
  // active filter/sort exactly as the grid shows them.
  const exportAll = async (format: RowsExportFormat) => {
    if (exporting) return;
    exportCancelled.current = false;
    const chunkSize = 500;
    const collected: Row[] = [];
    let knownTotal = total;
    setExporting({ format, fetched: 0, total: knownTotal });
    try {
      let offset: number | null = 0;
      while (offset !== null && !exportCancelled.current) {
        const chunk: { total: number; rows: unknown[] } = await queryClient.fetchQuery(
          trpc.db.rows.queryOptions({
            connectionId,
            schema,
            table,
            limit: chunkSize,
            offset,
            orderBy,
            orderDir,
            filter: appliedFilter || undefined,
            conditions: appliedConditions.length > 0 ? appliedConditions : undefined,
            rawWhere: appliedRawWhere || undefined,
          }),
        );
        knownTotal = chunk.total;
        collected.push(...(chunk.rows as Row[]));
        setExporting({ format, fetched: collected.length, total: knownTotal });
        offset =
          chunk.rows.length === 0
            ? null
            : exportProgressCalc(collected.length, knownTotal).nextOffset;
      }
      if (exportCancelled.current) {
        toast.add({ title: i18n.t('panelUx.exportAllCancelled') });
        return;
      }
      exportPage(format, columnNames, collected, table, -1);
    } catch (error) {
      toast.add({
        title: i18n.t('panelUx.exportAllFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setExporting(null);
    }
  };

  useToolbarContributions('data', {
    menus: {
      panel: {
        label: 'Database',
        items: [
          {
            id: 'db.copy-csv',
            separatorBefore: true,
            label: 'Copy page as CSV',
            disabled: rows.length === 0,
            onSelect: () =>
              void writeClipboardText(
                rowsToCsv(
                  columnsMeta.map((column) => column.name),
                  rows,
                ),
                { source: `Database ${table} page` },
              ),
          },
          {
            id: 'db.insert-row',
            label: 'Insert row…',
            icon: Plus,
            separatorBefore: true,
            onSelect: () => setRowForm({ mode: 'insert' }),
          },
          {
            id: 'db.export-page-csv',
            label: i18n.t('panelUx.exportPageCsv'),
            icon: Download,
            onSelect: () =>
              exportPage(
                'csv',
                columnsMeta.map((c) => c.name),
                rows,
                table,
                page,
              ),
          },
          {
            id: 'db.export-whole-csv',
            label: i18n.t('panelUx.exportWholeCsv'),
            icon: Download,
            disabled: total === 0 || exportProgress !== null,
            disabledReason: exportProgress ? 'Export already running' : 'Table is empty',
            onSelect: () => void exportWholeTable('csv'),
          },
          {
            id: 'db.export-whole-json',
            label: i18n.t('panelUx.exportWholeJson'),
            icon: Download,
            disabled: total === 0 || exportProgress !== null,
            disabledReason: exportProgress ? 'Export already running' : 'Table is empty',
            onSelect: () => void exportWholeTable('json'),
          },
          ...([1, 24, 168] as const).map((intervalHours) => ({
            id: `db.export-schedule-${intervalHours}`,
            label: i18n.t(
              intervalHours === 1
                ? 'panelUx.exportScheduleHourly'
                : intervalHours === 24
                  ? 'panelUx.exportScheduleDaily'
                  : 'panelUx.exportScheduleWeekly',
            ),
            checked: currentSchedule?.intervalHours === intervalHours,
            onSelect: () =>
              setScheduleMutate({ connectionId, schema, table, format: 'csv', intervalHours }),
          })),
          ...(currentSchedule
            ? [
                {
                  id: 'db.export-schedule-stop',
                  label: i18n.t('panelUx.exportScheduleStop'),
                  onSelect: () =>
                    removeScheduleMutate({ connectionId, schema, table, format: 'csv' }),
                },
              ]
            : []),
          {
            id: 'db.export-page-json',
            label: i18n.t('panelUx.exportPageJson'),
            icon: Download,
            onSelect: () =>
              exportPage(
                'json',
                columnsMeta.map((c) => c.name),
                rows,
                table,
                page,
              ),
          },
          {
            id: 'db.export-all-csv',
            label: i18n.t('panelUx.exportAllCsv', { count: total }),
            icon: Download,
            disabled: total === 0 || exporting !== null,
            onSelect: () => void exportAll('csv'),
          },
          {
            id: 'db.export-all-json',
            label: i18n.t('panelUx.exportAllJson', { count: total }),
            icon: Download,
            disabled: total === 0 || exporting !== null,
            onSelect: () => void exportAll('json'),
          },
        ],
      },
    },
    actions: [
      {
        id: 'db.insert-row',
        label: 'Insert row',
        icon: Plus,
        onSelect: () => setRowForm({ mode: 'insert' }),
      },
    ],
  });

  if (meta.error) {
    return (
      <PanelError
        title="Could not load table"
        error={meta.error}
        onRetry={() => void meta.refetch()}
      />
    );
  }
  if (rowsQuery.error) {
    return (
      <PanelError
        title="Could not load rows"
        error={rowsQuery.error}
        onRetry={() => void rowsQuery.refetch()}
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 p-2 pb-1">
        <div className="relative">
          <Search className="absolute top-2 start-2 size-4 text-muted-foreground" />
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setAppliedFilter(filter);
                setPage(0);
              }
            }}
            placeholder="Filter all columns… (Enter)"
            className="h-8 w-56 ps-8"
          />
        </div>
        <Button
          size="sm"
          variant={filterOpen || activeFilterCount > 0 ? 'secondary' : 'ghost'}
          className="h-8"
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen(!filterOpen)}
        >
          <ListFilter className="size-4" />
          {i18n.t('panelUx.filterBuilder')}
          {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </Button>
        {!hasPk && columnsMeta.length > 0 ? (
          <span className="text-xs text-muted-foreground">
            No primary key: inline edit/delete disabled, use SQL.
          </span>
        ) : null}
        <span className="ms-auto text-xs text-muted-foreground">
          {formatCount(total, i18n.language)} rows
        </span>
      </div>

      {exportProgress ? (
        <div className="flex items-center gap-2 px-2 pb-1 text-xs text-muted-foreground">
          <span>
            {i18n.t('panelUx.exportWholeProgress', {
              done: exportProgress.done,
              total: exportProgress.total || total,
            })}
          </span>
          <progress
            className="h-1.5 flex-1"
            value={exportProgress.done}
            max={Math.max(1, exportProgress.total || total)}
            aria-label={i18n.t('panelUx.exportWholeCsv')}
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1.5 text-xs"
            onClick={() => {
              exportCancelRef.current = true;
            }}
          >
            {i18n.t('panelUx.exportCancel')}
          </Button>
        </div>
      ) : currentSchedule ? (
        <div className="flex flex-wrap items-center gap-2 px-2 pb-1 text-xs text-muted-foreground">
          <span>
            {i18n.t('panelUx.exportScheduleActive', {
              when: new Date(exportScheduleNextRun(currentSchedule)).toLocaleString(i18n.language),
            })}
          </span>
          {currentSchedule.lastStatus === 'error' && currentSchedule.lastError ? (
            <span className="text-destructive">
              {i18n.t('panelUx.exportScheduleLastFailed', { error: currentSchedule.lastError })}
            </span>
          ) : null}
          {currentSchedule.hasDownload ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-xs"
              onClick={() => {
                fireAndForget(
                  'download db export schedule result',
                  (async () => {
                    try {
                      const download = await queryClient.fetchQuery(
                        trpc.db.exportScheduleDownload.queryOptions({ id: currentSchedule.id }),
                      );
                      const url = URL.createObjectURL(
                        new Blob([download.content], { type: download.contentType }),
                      );
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = download.fileName;
                      link.click();
                      URL.revokeObjectURL(url);
                    } catch (error) {
                      toast.add({
                        title: i18n.t('panelUx.exportScheduleFailed'),
                        description: error instanceof Error ? error.message : String(error),
                      });
                    }
                  })(),
                );
              }}
            >
              {i18n.t('panelUx.exportScheduleDownload')}
            </Button>
          ) : null}
        </div>
      ) : null}

      {filterOpen ? (
        <FilterBuilder
          columns={columnsMeta.map((column) => column.name)}
          conditions={conditions}
          rawWhere={rawWhere}
          onConditionsChange={setConditions}
          onRawWhereChange={setRawWhere}
          onApply={applyFilters}
          onClearAll={clearAllFilters}
        />
      ) : null}

      <div
        ref={gridRef}
        className="min-h-0 flex-1 overflow-auto"
        data-db-virtualised={virtualised || undefined}
        data-db-mounted-rows={mountedRows.length}
        onScroll={(event) => {
          const element = event.currentTarget;
          if (scrollFrameRef.current) return;
          scrollFrameRef.current = requestAnimationFrame(() => {
            scrollFrameRef.current = 0;
            setGridScroll({ top: element.scrollTop, height: element.clientHeight });
          });
        }}
      >
        {meta.isPending || rowsQuery.isPending ? (
          <PanelLoading label="Loading rows…" />
        ) : (
          <Table>
            <TableHeader>
              {grid.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {virtualised && windowStart > 0 ? (
                <TableRow aria-hidden className="border-0 hover:bg-transparent">
                  <TableCell
                    colSpan={columns.length}
                    className="p-0"
                    style={{ height: windowStart * rowPitch }}
                  />
                </TableRow>
              ) : null}
              {mountedRows.map((row, index) => (
                <TableRow
                  key={row.id}
                  ref={
                    index === 0
                      ? (element: HTMLTableRowElement | null) => {
                          const height = element?.getBoundingClientRect().height ?? 0;
                          if (height > 0 && Math.abs(height - rowPitch) > 0.5) {
                            setRowPitch(height);
                          }
                        }
                      : undefined
                  }
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              {virtualised && windowEnd < rows.length ? (
                <TableRow aria-hidden className="border-0 hover:bg-transparent">
                  <TableCell
                    colSpan={columns.length}
                    className="p-0"
                    style={{ height: (rows.length - windowEnd) * rowPitch }}
                  />
                </TableRow>
              ) : null}
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {activeFilterCount > 0
                      ? 'No rows match the active filters.'
                      : 'This table is empty. Insert a row from the toolbar.'}
                    {activeFilterCount > 0 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ms-2 h-6 px-1.5 text-xs"
                        onClick={clearAllFilters}
                      >
                        {i18n.t('panelUx.filterClearAll')}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-border p-2 text-sm">
        <Select
          value={String(pageSize)}
          onValueChange={(value) => {
            if (value) {
              setPageSize(Number(value));
              setPage(0);
            }
          }}
        >
          <SelectTrigger className="h-8 w-24">
            <SelectValue placeholder={`${pageSize} / page`} />
          </SelectTrigger>
          <SelectContent>
            {[25, 50, 100, 250, 500].map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size} / page
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">
          Page {page + 1} of {pageCount}
        </span>
        {exporting ? (
          <span className="flex items-center gap-2" role="status">
            <Progress
              value={exportProgressCalc(exporting.fetched, exporting.total).percent}
              aria-label={i18n.t('panelUx.exportAllProgress', {
                fetched: exporting.fetched,
                total: exporting.total,
              })}
              className="w-32"
            />
            <span className="text-xs text-muted-foreground">
              {i18n.t('panelUx.exportAllProgress', {
                fetched: exporting.fetched,
                total: exporting.total,
              })}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1.5 text-xs"
              onClick={() => {
                exportCancelled.current = true;
              }}
            >
              {i18n.t('panelUx.exportCancel')}
            </Button>
          </span>
        ) : null}
        <span className="ms-auto flex gap-1">
          <Button
            size="icon"
            aria-label="Previous page"
            variant="ghost"
            className="size-8"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft className="size-4 rtl:-scale-x-100" />
          </Button>
          <Button
            size="icon"
            aria-label="Next page"
            variant="ghost"
            className="size-8"
            disabled={page + 1 >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight className="size-4 rtl:-scale-x-100" />
          </Button>
        </span>
      </div>

      {rowForm ? (
        <RowFormDialog
          connectionId={connectionId}
          schema={schema}
          table={table}
          columns={columnsMeta}
          initial={rowForm.mode === 'edit' ? rowForm.row : null}
          onClose={() => setRowForm(null)}
        />
      ) : null}
      <ConfirmDialog confirm={confirm} onClose={() => setConfirmState(null)} />
    </div>
  );
}
