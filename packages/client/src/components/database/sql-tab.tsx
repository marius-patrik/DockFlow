import { formatCount } from '@dockflow/lib/number-format/format-count';
import { classifySqlRisk } from '@dockflow/lib/panel-ux/classify-sql-risk';
import { explainPlanSql } from '@dockflow/lib/panel-ux/explain-plan-sql';
import { loadQueryHistoryStore } from '@dockflow/lib/panel-ux/load-query-history-store';
import { type ExplainPlanNode, parseExplainPlan } from '@dockflow/lib/panel-ux/parse-explain-plan';
import type { QueryHistoryStore } from '@dockflow/lib/panel-ux/query-history-types';
import { recordQueryRun } from '@dockflow/lib/panel-ux/record-query-run';
import { removeSavedQuery } from '@dockflow/lib/panel-ux/remove-saved-query';
import { saveQueryHistoryStore } from '@dockflow/lib/panel-ux/save-query-history-store';
import { savedQueryName } from '@dockflow/lib/panel-ux/saved-query-name';
import { sqlRowCountPreview } from '@dockflow/lib/panel-ux/sql-row-count-preview';
import { upsertSavedQuery } from '@dockflow/lib/panel-ux/upsert-saved-query';
import { classifyDestructiveSql } from '@dockflow/plugin-database/functions/classify-destructive-sql';
import type { Engine, Row } from '@dockflow/plugin-database/functions/database-types';
import { formatValue } from '@dockflow/plugin-database/functions/format-value';
import Editor from '@monaco-editor/react';
import { useMutation } from '@tanstack/react-query';
import { flexRender } from '@tanstack/react-table';
import {
  getCoreRowModel,
  type LegacyColumnDef,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import { TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Play } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import i18n from '@/i18n';
import { requestConfirm } from '@/lib/confirm/request-confirm';
import { useTRPC } from '@/lib/trpc';
import { confirmDestructiveEnabled } from '../../lib/confirm-destructive-enabled';
import { registerMonacoClipboard } from '../../lib/register-monaco-clipboard';
import { useMonacoOptions } from '../../lib/use-monaco-options';
import { useMonacoTheme } from '../../lib/use-monaco-theme';
import { useToolbarContributions } from '../../lib/use-toolbar-contributions';
import { PanelEmpty } from '../panel-empty';
import { PanelError } from '../panel-error';
import { ExplainPlanView } from './explain-plan-view';
import { useInvalidateDb } from './use-invalidate-db';

interface QueryResult {
  columns: string[];
  rows: Row[];
  rowCount: number;
  command: string;
  durationMs: number;
}

export function SqlTab({ connectionId, engine }: { connectionId: number | null; engine: Engine }) {
  const { t } = useTranslation();
  const monacoTheme = useMonacoTheme();
  const monacoOptions = useMonacoOptions();
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();
  const [sql, setSql] = useState(
    engine === 'sqlite'
      ? "select name from sqlite_master where type = 'table';"
      : "select table_name from information_schema.tables where table_schema = 'public';",
  );
  const [readOnly, setReadOnly] = useState(true);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<ExplainPlanNode[] | null>(null);
  const [store, setStore] = useState<QueryHistoryStore>(() => loadQueryHistoryStore());
  const [emptySql, setEmptySql] = useState(false);

  const updateStore = (next: QueryHistoryStore) => {
    setStore(next);
    saveQueryHistoryStore(next);
  };
  const recordRun = (runSql: string, ok: boolean) => {
    const current = loadQueryHistoryStore();
    updateStore({
      ...current,
      history: recordQueryRun(current.history, {
        sql: runSql,
        connectionId,
        ranAt: Date.now(),
        ok,
      }),
    });
  };

  const runQuery = useMutation(
    trpc.db.query.mutationOptions({
      onSuccess: async (data, variables) => {
        recordRun(variables.sql, true);
        setPlan(null);
        setResult(data as QueryResult);
        setError(null);
        await invalidate();
      },
      onError: (mutationError, variables) => {
        recordRun(variables.sql, false);
        setError(mutationError.message);
        setResult(null);
      },
    }),
  );

  const previewQuery = useMutation(trpc.db.query.mutationOptions());

  const run = async () => {
    // Forms never silently disable submit for blank input: Run
    // stays enabled and a blank click explains itself inline.
    if (!sql.trim()) {
      setEmptySql(true);
      return;
    }
    setEmptySql(false);
    // Destructive SQL with writes enabled asks first (UX §20 Database):
    // DROP/TRUNCATE, or DELETE/UPDATE without WHERE. Read-only mode is
    // already rejected server-side, so it never prompts.
    const risk = classifySqlRisk(sql);
    // Checklist E classifier adds ALTER … DROP COLUMN, which the
    // risk levels treat as a plain write.
    const verdict = classifyDestructiveSql(sql);
    const destructive = risk.level === 'destructive' || verdict.destructive;
    const reasons = [...risk.reasons, ...(verdict.destructive ? [verdict.summary] : [])];
    if (!readOnly && destructive && confirmDestructiveEnabled()) {
      // Row-count preview (§20 Database): count each named table
      // read-only first, so the confirm names the rows at stake. A
      // failed count says so instead of blocking the decision.
      const previewLines: string[] = [];
      for (const preview of sqlRowCountPreview(sql, engine)) {
        try {
          const counted = (await previewQuery.mutateAsync({
            connectionId,
            sql: preview.countSql,
            readOnly: true,
          })) as QueryResult;
          const total = Number(counted.rows[0]?.total ?? counted.rows[0]?.count ?? NaN);
          previewLines.push(
            t('panelUx.sqlRowCountPreview', {
              table: preview.table,
              count: total,
            }),
          );
        } catch {
          previewLines.push(t('panelUx.sqlRowCountUnknown', { table: preview.table }));
        }
      }
      const confirmed = await requestConfirm({
        title: t('panelUx.sqlConfirmTitle'),
        description: [
          t('panelUx.sqlConfirmBody', { reasons: [...new Set(reasons)].join('; ') }),
          ...previewLines,
        ].join('\n'),
        actionLabel: t('panelUx.sqlConfirmAction'),
        destructive: true,
      });
      if (!confirmed) return;
    }
    runQuery.mutate({ connectionId, sql, readOnly });
  };

  const explainQuery = useMutation(
    trpc.db.query.mutationOptions({
      onSuccess: (data) => {
        const explained = data as QueryResult;
        setPlan(parseExplainPlan(explained.columns, explained.rows));
        setResult(null);
        setError(null);
      },
      onError: (mutationError) => {
        setError(mutationError.message);
        setPlan(null);
      },
    }),
  );

  // Explain never executes the statement (no ANALYZE) and always
  // runs read-only, so a write can be planned safely (UX §20).
  const explainSql = explainPlanSql(sql, engine);
  const explain = () => {
    if (!explainSql) {
      setEmptySql(true);
      return;
    }
    setEmptySql(false);
    explainQuery.mutate({ connectionId, sql: explainSql, readOnly: true });
  };

  useToolbarContributions('data', {
    menus: {
      panel: {
        label: 'Database',
        items: [
          {
            id: 'db.run-sql',
            label: runQuery.isPending ? 'Running…' : 'Run SQL',
            icon: Play,
            shortcut: '⌘↵',
            separatorBefore: true,
            disabled: runQuery.isPending,
            onSelect: run,
          },
          {
            id: 'db.explain-plan',
            label: t('panelUx.explainPlanAction'),
            disabled: explainQuery.isPending,
            onSelect: explain,
          },
          {
            id: 'db.read-only',
            label: 'Read-only',
            checked: readOnly,
            onSelect: () => setReadOnly((value) => !value),
          },
          {
            id: 'db.save-query',
            label: t('panelUx.sqlSaveQuery'),
            disabled: !sql.trim(),
            separatorBefore: true,
            onSelect: () =>
              updateStore({
                ...store,
                saved: upsertSavedQuery(store.saved, sql, connectionId, Date.now()),
              }),
          },
          {
            id: 'db.saved-queries',
            label: t('panelUx.sqlSavedQueries'),
            disabled: store.saved.length === 0,
            submenu: store.saved.map((entry) => ({
              id: `db.saved-query.${entry.name}`,
              label: entry.name,
              onSelect: () => setSql(entry.sql),
            })),
          },
          {
            id: 'db.remove-saved-query',
            label: t('panelUx.sqlRemoveSavedQuery'),
            disabled: store.saved.length === 0,
            submenu: store.saved.map((entry) => ({
              id: `db.remove-saved-query.${entry.name}`,
              label: entry.name,
              destructive: true,
              onSelect: () =>
                updateStore({ ...store, saved: removeSavedQuery(store.saved, entry.name) }),
            })),
          },
          {
            id: 'db.query-history',
            label: t('panelUx.sqlQueryHistory'),
            disabled: store.history.length === 0,
            submenu: store.history.slice(0, 20).map((entry, index) => ({
              id: `db.query-history.${index}`,
              label: `${entry.ok ? '' : '✗ '}${savedQueryName(entry.sql)}`,
              onSelect: () => setSql(entry.sql),
            })),
          },
          {
            id: 'db.clear-query-history',
            label: t('panelUx.sqlClearHistory'),
            disabled: store.history.length === 0,
            onSelect: () => updateStore({ ...store, history: [] }),
          },
        ],
      },
    },
    actions: [
      {
        id: 'db.run-sql',
        label: 'Run SQL',
        icon: Play,
        shortcut: '⌘↵',
        disabled: runQuery.isPending,
        onSelect: run,
      },
      {
        id: 'db.explain-plan',
        label: t('panelUx.explainPlanAction'),
        disabled: explainQuery.isPending,
        onSelect: explain,
      },
    ],
    status: [
      {
        id: 'db.sql-mode',
        label: i18n.t(readOnly ? 'panelUx.sqlModeReadOnly' : 'panelUx.sqlModeWrites'),
        icon: readOnly ? undefined : TriangleAlert,
        detail: {
          description: i18n.t('panelUx.sqlModeHint'),
          rows: [
            {
              label: i18n.t('panelUx.sqlModeRow'),
              value: i18n.t(readOnly ? 'panelUx.sqlModeReadOnly' : 'panelUx.sqlModeWrites'),
            },
            {
              label: i18n.t('panelUx.sqlModeEffectRow'),
              value: i18n.t(
                readOnly ? 'panelUx.sqlModeReadOnlyEffect' : 'panelUx.sqlModeWritesEffect',
              ),
            },
          ],
        },
      },
    ],
  });

  const columns = useMemo<LegacyColumnDef<Row>[]>(
    () =>
      (result?.columns ?? []).map((name) => ({
        id: name,
        accessorKey: name,
        header: name,
        cell: ({ row }) => (
          <Tip content={formatValue(row.original[name])}>
            <span
              className={`block max-w-96 truncate font-mono text-xs ${
                row.original[name] === null ? 'text-muted-foreground italic' : ''
              }`}
            >
              {formatValue(row.original[name])}
            </span>
          </Tip>
        ),
      })),
    [result],
  );
  const grid = useLegacyTable({
    data: result?.rows ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="flex h-full flex-col">
      <div className="h-48 shrink-0 border-b border-border">
        <Editor
          language="sql"
          theme={monacoTheme}
          value={sql}
          onChange={(value) => {
            setSql(value ?? '');
            setEmptySql(false);
          }}
          onMount={(editor) => {
            const dispose = registerMonacoClipboard(editor);
            editor.onDidDispose(dispose);
          }}
          options={monacoOptions}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {emptySql && (error || plan || result) ? (
          <p role="alert" className="border-b border-border px-3 py-1.5 text-xs text-destructive">
            {t('panelUx.sqlEmpty')}
          </p>
        ) : null}
        {error ? (
          <div className="p-3">
            <PanelError title="Query failed" error={new Error(error)} />
          </div>
        ) : plan ? (
          <ExplainPlanView nodes={plan} />
        ) : result ? (
          <>
            <p className="border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
              {result.command} · {formatCount(result.rowCount, i18n.language)} row
              {result.rowCount === 1 ? '' : 's'}
              {result.rows.length < result.rowCount ? ` (showing first ${result.rows.length})` : ''}{' '}
              · {result.durationMs} ms
            </p>
            {result.columns.length > 0 ? (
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
                </TableBody>
              </Table>
            ) : null}
          </>
        ) : (
          <PanelEmpty
            kind="no-data"
            title="No results yet"
            description="Write SQL above and run it. Read-only mode rejects writes at the Postgres level."
          >
            <Button size="sm" disabled={runQuery.isPending} onClick={() => void run()}>
              <Play className="size-4" /> Run SQL
            </Button>
            {emptySql ? (
              <p role="alert" className="text-xs text-destructive">
                {t('panelUx.sqlEmpty')}
              </p>
            ) : null}
          </PanelEmpty>
        )}
      </div>
    </div>
  );
}
