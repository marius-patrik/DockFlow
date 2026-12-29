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
import { PanelError, PanelLoading } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { readClipboardText, registerClipboardProvider, writeClipboardText } from '@/lib/clipboard';
import { useContextActions } from '@/lib/context-target';
import { inverseRowValues, rowSnapshot } from '@/lib/database/row-undo';
import { rowsToCsv } from '@/lib/database/rows-to-csv';
import { formatCount } from '@/lib/number-format/format-count';
import { exportScheduleNextRun } from '@/lib/panel-ux/export-schedule-next-run';
import type { ExportSchedule } from '@/lib/panel-ux/export-schedule-types';
import {
  formatRowCopy,
  ROW_COPY_FORMATS,
  type RowCopyFormat,
} from '@/lib/panel-ux/format-row-copy';
import { formatRowsExport, type RowsExportFormat } from '@/lib/panel-ux/format-rows-export';
import { nextGridCell } from '@/lib/panel-ux/next-grid-cell';
import { parseExportSchedules } from '@/lib/panel-ux/parse-export-schedules';
import { removeExportSchedule } from '@/lib/panel-ux/remove-export-schedule';
import type { RowFilterCondition } from '@/lib/panel-ux/row-filter-condition';
import { rowsExportFileName } from '@/lib/panel-ux/rows-export-file-name';
import { upsertExportSchedule } from '@/lib/panel-ux/upsert-export-schedule';
import { wholeTableExportFileName } from '@/lib/panel-ux/whole-table-export-file-name';
import { confirmDestructiveEnabled } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPC } from '@/lib/trpc';
import { ConfirmDialog } from './confirm-dialog';
import type { ConfirmState, Row } from './database-types';
import { draftOf } from './draft-of';
import { FilterBuilder } from './filter-builder';
import { formatValue } from './format-value';
import { mutationToast } from './mutation-toast';
import { parseValue } from './parse-value';
import { RowFormDialog } from './row-form-dialog';
import { useInvalidateDb } from './use-invalidate-db';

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
  void writeClipboardText(formatRowCopy(columns, row, format), {
    source: `Database ${table} row`,
  });
}

function copyRowActions(row: Row, columns: readonly string[], table: string) {
  return ROW_COPY_FORMATS.map((format) => ({
    id: `db.row.copy-${format}`,
    label: copyRowLabel(format),
    onSelect: () => copyRow(row, format, columns, table),
  }));
}

// Download the visible page as CSV/JSON (grid export, §20 Database).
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
  const [editing, setEditing] = useState<{ row: Row; column: string; draft: string } | null>(null);
  const [focusedCell, setFocusedCell] = useState<{ row: Row; column: string } | null>(null);
  const [rowForm, setRowForm] = useState<{ mode: 'insert' } | { mode: 'edit'; row: Row } | null>(
    null,
  );
  const [confirm, setConfirmState] = useState<ConfirmState | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const exportCancelRef = useRef(false);
  const editCancelRef = useRef(false);
  const [schedules, setSchedules] = useState<ExportSchedule[]>(() =>
    parseExportSchedules(localStorage.getItem('dockflow-db-export-schedules')),
  );
  const persistSchedules = useCallback((next: ExportSchedule[]) => {
    setSchedules(next);
    localStorage.setItem('dockflow-db-export-schedules', JSON.stringify(next));
  }, []);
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

  const saveCell = useCallback(() => {
    if (!editing) return;
    const column = columnsMeta.find((entry) => entry.name === editing.column);
    if (!column) return;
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
    setEditing(null);
  }, [
    editing,
    columnsMeta,
    connectionId,
    schema,
    table,
    pkOf,
    updateRowMutate,
    revertRowMutate,
    invalidate,
  ]);

  const focusGridCell = useCallback((rowIndex: number, columnName: string) => {
    requestAnimationFrame(() => {
      gridRef.current
        ?.querySelector<HTMLElement>(
          `[data-db-cell-row="${rowIndex}"][data-db-cell-column="${CSS.escape(columnName)}"]`,
        )
        ?.focus();
    });
  }, []);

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

  // Scheduled export runner: checked on open and every 30 s while this
  // table is open; a due schedule exports the whole unfiltered table
  // and records the run, collapsing missed intervals into one run.
  const exportWholeRef = useRef(exportWholeTable);
  exportWholeRef.current = exportWholeTable;
  const scheduleAttemptRef = useRef(0);
  useEffect(() => {
    if (!currentSchedule) return;
    let cancelled = false;
    const check = async () => {
      const nextRun = exportScheduleNextRun(currentSchedule);
      if (cancelled || Date.now() < nextRun || scheduleAttemptRef.current === nextRun) return;
      scheduleAttemptRef.current = nextRun;
      const ok = await exportWholeRef.current('csv', true);
      if (ok && !cancelled) {
        persistSchedules(
          upsertExportSchedule(schedules, { ...currentSchedule, lastRunAt: Date.now() }),
        );
      }
    };
    void check();
    const timer = setInterval(() => void check(), 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // schedules identity changes after a run, which re-arms the timer.
  }, [currentSchedule, schedules, persistSchedules]);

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
            const isEditing =
              editing !== null &&
              editing.column === column.name &&
              pkColumns.every((name) => editing.row[name] === row.original[name]);
            if (isEditing) {
              return (
                <Input
                  autoFocus
                  value={editing.draft}
                  onChange={(event) => setEditing({ ...editing, draft: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      saveCell();
                      focusGridCell(row.index, column.name);
                    } else if (event.key === 'Escape') {
                      // Cancel must not fall through to the blur-save.
                      editCancelRef.current = true;
                      setEditing(null);
                      focusGridCell(row.index, column.name);
                    } else if (event.key === 'Tab') {
                      const next = nextGridCell(
                        { row: row.index, column: columnIndex },
                        'Tab',
                        rows.length,
                        columnsMeta.length,
                        { shift: event.shiftKey },
                      );
                      if (next) {
                        event.preventDefault();
                        saveCell();
                        const target = columnsMeta[next.column];
                        if (target) focusGridCell(next.row, target.name);
                      }
                    }
                  }}
                  onBlur={() => {
                    if (editCancelRef.current) {
                      editCancelRef.current = false;
                      return;
                    }
                    saveCell();
                  }}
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
                  data-db-cell-value={value === null ? '' : formatValue(value)}
                  data-db-cell-column={column.name}
                  data-db-cell-row={row.index}
                  className={`block max-w-72 truncate text-left font-mono text-xs ${
                    value === null ? 'text-muted-foreground italic' : ''
                  }`}
                  onClick={() => setFocusedCell({ row: row.original, column: column.name })}
                  onFocus={() => setFocusedCell({ row: row.original, column: column.name })}
                  onKeyDown={(event) => {
                    if ((event.key === 'Enter' || event.key === 'F2') && hasPk) {
                      event.preventDefault();
                      setEditing({ row: row.original, column: column.name, draft: draftOf(value) });
                      return;
                    }
                    const next = nextGridCell(
                      { row: row.index, column: columnIndex },
                      event.key,
                      rows.length,
                      columnsMeta.length,
                      { shift: event.shiftKey, ctrlOrMeta: event.ctrlKey || event.metaKey },
                    );
                    if (next) {
                      event.preventDefault();
                      const target = columnsMeta[next.column];
                      if (target) focusGridCell(next.row, target.name);
                    }
                  }}
                  onDoubleClick={() => {
                    if (hasPk) {
                      setEditing({ row: row.original, column: column.name, draft: draftOf(value) });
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
      deleteWithUndo,
      setConfirm,
      rows.length,
      focusGridCell,
    ],
  );

  const grid = useLegacyTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });

  const columnNames = useMemo(() => columnsMeta.map((column) => column.name), [columnsMeta]);

  // Clipboard context for grid cells: copy cell value, paste into cell
  // (opens inline edit with the pasted draft), copy row in any format.
  const gridRef = useRef<HTMLDivElement>(null);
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
          setEditing({ row, column: cell.dataset.dbCellColumn ?? '', draft: text });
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
  }, [rows, columnNames, hasPk, table]);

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
              onSelect: () => setEditing({ row, column, draft: draftOf(row[column]) }),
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
                    onSelect: () =>
                      setEditing({
                        row: focusedCell.row,
                        column: focusedCell.column,
                        draft: draftOf(focusedCell.row[focusedCell.column]),
                      }),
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

  const downloadPage = (format: 'csv' | 'json') => {
    const columns = columnsMeta.map((column) => column.name);
    const body = format === 'csv' ? rowsToCsv(columns, rows) : JSON.stringify(rows, null, 2);
    const url = URL.createObjectURL(
      new Blob([body], { type: format === 'csv' ? 'text/csv' : 'application/json' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${table}-page-${page + 1}.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  useToolbarContributions('data', {
    menus: {
      panel: {
        label: 'Database',
        items: [
          {
            id: 'db.export-csv',
            label: `Export page as CSV (${rows.length} rows)`,
            separatorBefore: true,
            disabled: rows.length === 0,
            onSelect: () => downloadPage('csv'),
          },
          {
            id: 'db.export-json',
            label: `Export page as JSON (${rows.length} rows)`,
            disabled: rows.length === 0,
            onSelect: () => downloadPage('json'),
          },
          {
            id: 'db.copy-csv',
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
          ...([1, 24, 24 * 7] as const).map((intervalHours) => ({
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
              persistSchedules(
                upsertExportSchedule(schedules, {
                  connectionId,
                  schema,
                  table,
                  format: 'csv',
                  intervalHours,
                  createdAt: currentSchedule?.createdAt ?? Date.now(),
                  lastRunAt: currentSchedule?.lastRunAt ?? null,
                }),
              ),
          })),
          ...(currentSchedule
            ? [
                {
                  id: 'db.export-schedule-stop',
                  label: i18n.t('panelUx.exportScheduleStop'),
                  onSelect: () =>
                    persistSchedules(
                      removeExportSchedule(schedules, {
                        connectionId,
                        schema,
                        table,
                        format: 'csv',
                      }),
                    ),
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
          <Search className="absolute top-2 left-2 size-4 text-muted-foreground" />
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
            className="h-8 w-56 pl-8"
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
        <span className="ml-auto text-xs text-muted-foreground">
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
        <p className="px-2 pb-1 text-xs text-muted-foreground">
          {i18n.t('panelUx.exportScheduleActive', {
            when: new Date(exportScheduleNextRun(currentSchedule)).toLocaleString(i18n.language),
          })}
        </p>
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

      <div ref={gridRef} className="min-h-0 flex-1 overflow-auto">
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
              {grid.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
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
                        className="ml-2 h-6 px-1.5 text-xs"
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
        <span className="ml-auto flex gap-1">
          <Button
            size="icon"
            aria-label="Previous page"
            variant="ghost"
            className="size-8"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            size="icon"
            aria-label="Next page"
            variant="ghost"
            className="size-8"
            disabled={page + 1 >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight className="size-4" />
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
