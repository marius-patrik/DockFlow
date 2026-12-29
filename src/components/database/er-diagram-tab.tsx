import { useQuery } from '@tanstack/react-query';
import { KeyRound, Link2 } from 'lucide-react';
import { useMemo } from 'react';
import { PanelError, PanelLoading } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';
import { buildErDiagram, ER_HEADER_HEIGHT, ER_ROW_HEIGHT } from '@/lib/panel-ux/build-er-diagram';
import { ER_DIAGRAM_EDGE_STROKE_WIDTH } from '@/lib/svg-preview-stroke-widths';
import { useTRPC } from '@/lib/trpc';

/**
 * ER diagram for the current schema (§20 Database): tables as cards in
 * dependency layers, foreign keys as labelled edges. Clicking a table
 * opens it in the Rows tab.
 */
export function ErDiagramTab({
  connectionId,
  schema,
  onSelectTable,
}: {
  connectionId: number | null;
  schema: string;
  onSelectTable: (table: string) => void;
}) {
  const trpc = useTRPC();
  const query = useQuery(trpc.db.erDiagram.queryOptions({ connectionId, schema }));
  const diagram = useMemo(() => buildErDiagram(query.data?.tables ?? []), [query.data]);

  if (query.error) {
    return (
      <PanelError
        title={i18n.t('panelUx.erDiagram')}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (query.isPending) return <PanelLoading label={i18n.t('panelUx.erDiagram')} />;
  if (diagram.nodes.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
        {i18n.t('panelUx.erEmpty')}
      </div>
    );
  }

  const nodeByName = new Map(diagram.nodes.map((node) => [node.name, node]));
  const columnY = (table: string, column: string) => {
    const node = nodeByName.get(table);
    if (!node) return 0;
    const index = node.columns.findIndex((entry) => entry.name === column);
    return node.y + ER_HEADER_HEIGHT + Math.max(0, index) * ER_ROW_HEIGHT + ER_ROW_HEIGHT / 2;
  };

  return (
    <div className="flex h-full flex-col">
      {query.data?.truncated || diagram.externalReferences.length > 0 ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 p-2 pb-0 text-xs text-muted-foreground">
          {query.data?.truncated ? (
            <span>
              {i18n.t('panelUx.erTruncated', {
                shown: diagram.nodes.length,
                total: query.data.totalTables,
              })}
            </span>
          ) : null}
          {diagram.externalReferences.length > 0 ? (
            <span>
              {i18n.t('panelUx.erExternal', {
                refs: diagram.externalReferences
                  .map(
                    (edge) =>
                      `${edge.fromTable}.${edge.fromColumn} → ${edge.toTable}.${edge.toColumn}`,
                  )
                  .join(', '),
              })}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <div
          className="relative"
          style={{ width: diagram.width, height: diagram.height }}
          role="img"
          aria-label={`${i18n.t('panelUx.erDiagram')}: ${diagram.nodes
            .map((node) => node.name)
            .join(', ')}`}
        >
          <svg
            className="absolute inset-0"
            width={diagram.width}
            height={diagram.height}
            aria-hidden="true"
          >
            {diagram.edges.map((edge) => {
              const from = nodeByName.get(edge.fromTable);
              const to = nodeByName.get(edge.toTable);
              if (!from || !to) return null;
              const x1 = from.x;
              const y1 = columnY(edge.fromTable, edge.fromColumn);
              const x2 = to.x + to.width;
              const y2 = columnY(edge.toTable, edge.toColumn);
              const mid = Math.max(24, Math.abs(x1 - x2) / 2);
              return (
                <path
                  key={`${edge.fromTable}.${edge.fromColumn}-${edge.toTable}.${edge.toColumn}`}
                  d={`M ${x1} ${y1} C ${x1 - mid} ${y1}, ${x2 + mid} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth={ER_DIAGRAM_EDGE_STROKE_WIDTH}
                />
              );
            })}
          </svg>
          {diagram.nodes.map((node) => (
            <div
              key={node.name}
              className="absolute overflow-hidden rounded-md border border-border bg-card"
              style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
            >
              <Tip content={node.name}>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex h-7 w-full items-center truncate border-b border-border px-2 text-left text-xs font-semibold hover:bg-accent"
                  onClick={() => onSelectTable(node.name)}
                >
                  {node.name}
                </Button>
              </Tip>
              {node.columns.map((column) => (
                <div
                  key={column.name}
                  className="flex items-center gap-1 px-2 font-mono text-caption leading-flat"
                  style={{ height: ER_ROW_HEIGHT }}
                >
                  {column.primaryKey ? <KeyRound className="size-3 shrink-0" /> : null}
                  {column.foreignKey ? <Link2 className="size-3 shrink-0" /> : null}
                  <span className="truncate">{column.name}</span>
                  <span className="ml-auto truncate text-muted-foreground">{column.type}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
