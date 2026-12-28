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
import { Database, Play } from '@/components/AnimatedIcon';
import { PanelEmpty, PanelError } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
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
import { classifyDestructiveSql } from '@/lib/database/classify-destructive-sql';
import { registerMonacoClipboard, useMonacoOptions, useMonacoTheme } from '@/lib/monaco';
import { formatCount } from '@/lib/number-format/format-count';
import { classifySqlRisk } from '@/lib/panel-ux/classify-sql-risk';
import { explainPlanSql } from '@/lib/panel-ux/explain-plan-sql';
import { type ExplainPlanNode, parseExplainPlan } from '@/lib/panel-ux/parse-explain-plan';
import { confirmDestructiveEnabled } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import type { Engine, Row } from './database-types';
import { ExplainPlanView } from './explain-plan-view';
import { formatValue } from './format-value';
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

  const runQuery = useMutation(
    trpc.db.query.mutationOptions({
      onSuccess: async (data) => {
        setPlan(null);
        setResult(data as QueryResult);
        setError(null);
        await invalidate();
      },
      onError: (mutationError) => {
        setError(mutationError.message);
        setResult(null);
      },
    }),
  );

  const run = async () => {
    if (!sql.trim()) return;
    // Destructive SQL with writes enabled asks first (UX §20 Database):
    // DROP/TRUNCATE, DELETE/UPDATE without WHERE, ALTER … DROP COLUMN.
    // Both classifiers run so neither's coverage is lost; read-only
    // mode is already rejected server-side, so it never prompts.
    const risk = classifySqlRisk(sql);
    const verdict = classifyDestructiveSql(sql);
    const reasons = [
      ...risk.reasons,
      ...(verdict.destructive && !risk.reasons.includes(verdict.summary)
        ? [verdict.summary]
        : []),
    ];
    if (
      !readOnly &&
      (risk.level === 'destructive' || verdict.destructive) &&
      confirmDestructiveEnabled()
    ) {
      const confirmed = await requestConfirm({
        title: t('panelUx.sqlConfirmTitle'),
        description: t('panelUx.sqlConfirmBody', { reasons: reasons.join('; ') }),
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
    if (explainSql) explainQuery.mutate({ connectionId, sql: explainSql, readOnly: true });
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
            disabled: runQuery.isPending || !sql.trim(),
            onSelect: run,
          },
          {
            id: 'db.explain-plan',
            label: t('panelUx.explainPlanAction'),
            disabled: explainQuery.isPending || !explainSql,
            onSelect: explain,
          },
          {
            id: 'db.read-only',
            label: 'Read-only',
            checked: readOnly,
            onSelect: () => setReadOnly((value) => !value),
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
        disabled: runQuery.isPending || !sql.trim(),
        onSelect: run,
      },
      {
        id: 'db.explain-plan',
        label: t('panelUx.explainPlanAction'),
        disabled: explainQuery.isPending || !explainSql,
        onSelect: explain,
      },
    ],
    status: [
      {
        id: 'db.sql-mode',
        label: readOnly ? 'SQL read-only' : 'SQL writes enabled',
        icon: readOnly ? undefined : TriangleAlert,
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
          onChange={(value) => setSql(value ?? '')}
          onMount={(editor) => {
            const dispose = registerMonacoClipboard(editor);
            editor.onDidDispose(dispose);
          }}
          options={monacoOptions}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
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
          />
        )}
      </div>
    </div>
  );
}
