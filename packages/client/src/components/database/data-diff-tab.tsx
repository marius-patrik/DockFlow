import { diffRows, type RowsDiff } from '@dockflow/lib/panel-ux/diff-rows';
import type { Row, SavedConnection } from '@dockflow/plugin-database/functions/database-types';
import { formatValue } from '@dockflow/plugin-database/functions/format-value';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { useTRPC } from '@/lib/trpc';

const DIFF_ROW_CAP = 5000;
const DIFF_RENDER_CAP = 100;

/**
 * Data diff between environments (§20 Database): the same table in the
 * current connection/schema versus another connection/schema, matched
 * by primary key. Reads are paged through the rows procedure and capped
 * with the cap stated, never silently partial.
 */
export function DataDiffTab({
  connectionId,
  schema,
  table,
  savedConnections,
}: {
  connectionId: number | null;
  schema: string;
  table: string;
  savedConnections: SavedConnection[];
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [otherConnection, setOtherConnection] = useState<string>(
    connectionId === null ? String(savedConnections[0]?.id ?? 'builtin') : 'builtin',
  );
  const [otherSchema, setOtherSchema] = useState(schema);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{
    diff: RowsDiff;
    keyColumns: string[];
    truncated: boolean;
  } | null>(null);

  const meta = useQuery(trpc.db.table.queryOptions({ connectionId, schema, table }));
  const columns = useMemo(
    () => (meta.data?.columns ?? []).map((column) => column.name),
    [meta.data],
  );
  const pkColumns = useMemo(
    () => (meta.data?.columns ?? []).filter((column) => column.primaryKey).map((c) => c.name),
    [meta.data],
  );
  const keyColumns = pkColumns.length > 0 ? pkColumns : columns;

  const fetchSide = async (sideConnection: number | null, sideSchema: string) => {
    const rows: Row[] = [];
    let total = Number.POSITIVE_INFINITY;
    while (rows.length < Math.min(total, DIFF_ROW_CAP)) {
      const page = await queryClient.fetchQuery(
        trpc.db.rows.queryOptions({
          connectionId: sideConnection,
          schema: sideSchema,
          table,
          limit: 500,
          offset: rows.length,
          orderDir: 'asc',
        }),
      );
      total = page.total;
      rows.push(...page.rows);
      if (page.rows.length === 0) break;
    }
    return { rows, truncated: total > DIFF_ROW_CAP };
  };

  const run = async () => {
    setRunning(true);
    setResult(null);
    try {
      const otherId = otherConnection === 'builtin' ? null : Number(otherConnection);
      const [left, right] = await Promise.all([
        fetchSide(connectionId, schema),
        fetchSide(otherId, otherSchema.trim() || schema),
      ]);
      setResult({
        diff: diffRows(left.rows, right.rows, keyColumns, columns),
        keyColumns,
        truncated: left.truncated || right.truncated,
      });
    } catch (error) {
      toast.add({
        title: i18n.t('panelUx.dataDiffFailed'),
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setRunning(false);
    }
  };

  const keyLabel = (row: Row) =>
    keyColumns.map((column) => `${column}=${formatValue(row[column])}`).join(', ');

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-end gap-2 p-2 pb-1">
        <label htmlFor="data-diff-other" className="grid gap-1 text-xs text-muted-foreground">
          {i18n.t('panelUx.dataDiffOther')}
          <Select
            value={otherConnection}
            onValueChange={(value) => value && setOtherConnection(value)}
          >
            <SelectTrigger id="data-diff-other" className="h-8 w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="builtin">Dockflow (built-in)</SelectItem>
              {savedConnections.map((entry) => (
                <SelectItem key={entry.id} value={String(entry.id)}>
                  {entry.name} ({entry.engine})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label htmlFor="data-diff-schema" className="grid gap-1 text-xs text-muted-foreground">
          {i18n.t('panelUx.dataDiffSchema')}
          <Input
            id="data-diff-schema"
            value={otherSchema}
            onChange={(event) => setOtherSchema(event.target.value)}
            className="h-8 w-40"
          />
        </label>
        <Button
          size="sm"
          className="h-8"
          disabled={running || columns.length === 0}
          onClick={() => void run()}
        >
          {i18n.t('panelUx.dataDiffRun')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {schema}.{table}
        </span>
      </div>
      {pkColumns.length === 0 && columns.length > 0 ? (
        <p className="px-2 text-xs text-muted-foreground">{i18n.t('panelUx.dataDiffNoKey')}</p>
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto p-2 text-xs">
        {result ? (
          <div className="grid gap-3">
            <p className="font-medium">
              {i18n.t('panelUx.dataDiffSummary', {
                added: result.diff.added.length,
                removed: result.diff.removed.length,
                changed: result.diff.changed.length,
                unchanged: result.diff.unchangedCount,
              })}
            </p>
            {result.truncated ? (
              <p className="text-muted-foreground">
                {i18n.t('panelUx.dataDiffTruncated', { count: DIFF_ROW_CAP })}
              </p>
            ) : null}
            {result.diff.added.length === 0 &&
            result.diff.removed.length === 0 &&
            result.diff.changed.length === 0 ? (
              <p className="text-muted-foreground">{i18n.t('panelUx.dataDiffIdentical')}</p>
            ) : null}
            {result.diff.changed.slice(0, DIFF_RENDER_CAP).map((entry) => (
              <div key={keyLabel(entry.key)} className="grid gap-0.5">
                <span className="font-mono font-medium">{keyLabel(entry.key)}</span>
                {entry.changes.map((change) => (
                  <span key={change.column} className="ps-3 font-mono text-muted-foreground">
                    {change.column}: {formatValue(change.before)} → {formatValue(change.after)}
                  </span>
                ))}
              </div>
            ))}
            {result.diff.added.slice(0, DIFF_RENDER_CAP).map((row) => (
              <p key={`added-${keyLabel(row)}`} className="font-mono">
                + {keyLabel(row)}
              </p>
            ))}
            {result.diff.removed.slice(0, DIFF_RENDER_CAP).map((row) => (
              <p key={`removed-${keyLabel(row)}`} className="font-mono">
                − {keyLabel(row)}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
