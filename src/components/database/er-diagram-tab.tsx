import { useQueries } from '@tanstack/react-query';
import { KeyRound, Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PanelLoading } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';
import { erEdges } from '@/lib/panel-ux/er-edges';
import { useTRPC } from '@/lib/trpc';
import type { TableEntry } from './database-types';

/**
 * ER diagram for the current schema (UX checklist §20 Database):
 * one card per table with its columns, primary keys and foreign
 * keys, plus every relationship as a named edge below. Built from
 * the same table metadata the Structure tab reads; selecting a card
 * opens that table's rows.
 */
export function ErDiagramTab({
  connectionId,
  schema,
  entries,
  selectedTable,
  onSelectTable,
}: {
  connectionId: number | null;
  schema: string;
  entries: readonly TableEntry[];
  selectedTable: string | null;
  onSelectTable: (name: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const metas = useQueries({
    queries: entries.map((entry) =>
      trpc.db.table.queryOptions({ connectionId, schema, table: entry.name }),
    ),
  });
  const tables = entries.map((entry, index) => ({
    name: entry.name,
    columns: metas[index]?.data?.columns ?? [],
  }));
  const edges = erEdges(tables);
  const known = new Set(entries.map((entry) => entry.name));

  if (entries.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">{t('panelUx.noTablesInSchema')}</p>;
  }
  if (metas.some((meta) => meta.isPending)) {
    return <PanelLoading label={t('panelUx.erLoading')} />;
  }

  return (
    <div className="flex h-full flex-col overflow-auto p-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
        {tables.map((entry) => (
          <section
            key={entry.name}
            aria-label={entry.name}
            className={`min-w-0 rounded-lg border bg-card ${
              entry.name === selectedTable ? 'border-primary' : 'border-border'
            }`}
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              className="block w-full truncate px-3 py-2 text-left text-sm font-semibold hover:text-primary"
              onClick={() => onSelectTable(entry.name)}
            >
              {entry.name}
            </Button>
            <ul className="grid gap-0.5 px-3 pb-3">
              {entry.columns.map((column) => (
                <li
                  key={column.name}
                  className="flex min-w-0 items-center gap-1.5 font-mono text-xs"
                >
                  {column.primaryKey ? (
                    <KeyRound className="size-3 shrink-0 text-muted-foreground" />
                  ) : column.foreignKey ? (
                    <Link2 className="size-3 shrink-0 text-muted-foreground" />
                  ) : (
                    <span className="size-3 shrink-0" />
                  )}
                  <span className="truncate">{column.name}</span>
                  <span className="ml-auto shrink-0 text-muted-foreground">{column.type}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <h3 className="pt-4 pb-1 text-sm font-semibold">{t('panelUx.erRelations')}</h3>
      {edges.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('panelUx.erNoRelations')}</p>
      ) : (
        <ul className="grid gap-0.5 pb-2">
          {edges.map((edge) => (
            <li
              key={`${edge.fromTable}.${edge.fromColumn}`}
              className="font-mono text-xs text-muted-foreground"
            >
              {edge.fromTable}.{edge.fromColumn} → {edge.toTable}
              {edge.toColumn ? `.${edge.toColumn}` : ''}
              {known.has(edge.toTable) ? '' : ` (${i18n.t('panelUx.erExternal')})`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
