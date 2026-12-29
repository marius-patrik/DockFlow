import { Table2 } from 'lucide-react';
import { Eye, PanelLeftClose, Plus, RefreshCw, Search, SquarePen } from '@/components/AnimatedIcon';
import { PanelError } from '@/components/PanelStates';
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
import { Skeleton } from '@/components/ui/skeleton';
import i18n from '@/i18n';
import { ctxAttrs } from '@/lib/context-target';
import { beginPointerDrag } from '@/lib/drag/begin-pointer-drag';
import { formatCount } from '@/lib/number-format/format-count';
import { databaseConnectionState } from '@/lib/panel-ux/database-connection-state';
import { filterSchemaEntries } from '@/lib/panel-ux/filter-schema-entries';
import { useAppSearchInputVisible } from '@/lib/use-app-search-input';
import type { SavedConnection, TableEntry } from './database-types';

export function DatabaseSidebar({
  width,
  onWidthChange,
  connectionId,
  savedConnections,
  activeConnection,
  onSwitchConnection,
  onAddConnection,
  onEditConnection,
  onHide,
  schema,
  schemas,
  onSchemaChange,
  tableSearch,
  onTableSearchChange,
  onRefresh,
  onCreateTable,
  tablesPending,
  tablesError,
  onRetryTables,
  entries,
  selectedTable,
  onSelectTable,
  onPrefetchTable,
  onCancelPrefetchTable,
  hiddenInternal,
}: {
  width: number;
  onWidthChange: (width: number) => void;
  connectionId: number | null;
  savedConnections: SavedConnection[];
  activeConnection: SavedConnection | null;
  onSwitchConnection: (id: number | null) => void;
  onAddConnection: () => void;
  onEditConnection: () => void;
  onHide: () => void;
  schema: string;
  schemas: string[];
  onSchemaChange: (schema: string) => void;
  tableSearch: string;
  onTableSearchChange: (search: string) => void;
  onRefresh: () => void;
  onCreateTable: () => void;
  tablesPending: boolean;
  tablesError: unknown;
  onRetryTables: () => void;
  entries: TableEntry[];
  selectedTable: string | null;
  onSelectTable: (table: string) => void;
  /** §10 intent prefetch: dwelling on a table row warms schema + rows. */
  onPrefetchTable: (table: string) => void;
  onCancelPrefetchTable: (table: string) => void;
  hiddenInternal: number;
}) {
  const showSearchInput = useAppSearchInputVisible() || tableSearch.length > 0;
  const visibleEntries = filterSchemaEntries(entries, tableSearch);
  return (
    <>
      <aside
        className="flex shrink-0 flex-col bg-(--shell-background) text-(--shell-foreground)"
        style={{ width }}
      >
        <div className="flex shrink-0 flex-col gap-1.5 p-2 pb-1">
          <div className="flex items-center gap-1">
            <Select
              value={connectionId === null ? 'builtin' : String(connectionId)}
              onValueChange={(value) =>
                onSwitchConnection(value === 'builtin' ? null : Number(value))
              }
            >
              <SelectTrigger className="h-7 min-w-0 flex-1 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="builtin">Dockflow (built-in) · postgres</SelectItem>
                {savedConnections.map((entry) => (
                  <SelectItem key={entry.id} value={String(entry.id)}>
                    {entry.name} · {entry.engine}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Tip content="Add connection">
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={onAddConnection}
                aria-label="Add connection"
              >
                <Plus />
              </Button>
            </Tip>
            {activeConnection ? (
              <Tip content="Edit connection">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={onEditConnection}
                  aria-label="Edit connection"
                >
                  <SquarePen />
                </Button>
              </Tip>
            ) : null}
            <Tip content="Hide tables sidebar">
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={onHide}
                aria-label="Hide tables sidebar"
              >
                <PanelLeftClose />
              </Button>
            </Tip>
          </div>
          {(() => {
            const state = databaseConnectionState({
              connection: activeConnection,
              tablesPending,
              tablesError,
            });
            const label =
              state.kind === 'connecting'
                ? i18n.t('panelUx.dbConnecting')
                : state.kind === 'failed'
                  ? i18n.t('panelUx.dbConnectionFailed')
                  : state.builtin
                    ? i18n.t('panelUx.dbConnectedBuiltin')
                    : i18n.t('panelUx.dbConnected');
            return (
              <p
                role="status"
                data-db-connection-state={state.kind}
                className={`px-0.5 text-caption ${
                  state.kind === 'failed' ? 'text-destructive' : 'text-(--shell-foreground)/60'
                }`}
              >
                {label}
                {state.ssl ? ` · ${i18n.t('panelUx.dbSsl')}` : ''}
              </p>
            );
          })()}
          <Select value={schema} onValueChange={(value) => onSchemaChange(String(value))}>
            <SelectTrigger className="h-7 w-full text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {schemas.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {showSearchInput ? (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={tableSearch}
                onChange={(event) => onTableSearchChange(event.target.value)}
                placeholder={i18n.t('panelUx.searchTables')}
                className="h-7 pl-7 text-xs"
              />
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center justify-between px-2.5 pt-1 pb-0.5">
          <span className="text-xs font-medium text-(--shell-foreground)/70">Tables</span>
          <span className="flex items-center gap-0.5">
            <Tip content="Refresh">
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={onRefresh}
                aria-label="Refresh"
              >
                <RefreshCw className="size-3.5" />
              </Button>
            </Tip>
            <Tip content="New table">
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={onCreateTable}
                aria-label="New table"
              >
                <Plus className="size-3.5" />
              </Button>
            </Tip>
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
          {tablesPending ? (
            <div role="status" aria-label="Loading tables" className="grid gap-2 p-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : tablesError !== null ? (
            <div className="p-1">
              <PanelError
                title="Could not load tables"
                error={tablesError}
                onRetry={onRetryTables}
              />
            </div>
          ) : (
            visibleEntries.map((entry) => (
              <Button
                variant="row"
                size="sm"
                key={entry.name}
                type="button"
                {...ctxAttrs('db-table', { name: entry.name, label: entry.name })}
                onMouseEnter={() => onPrefetchTable(entry.name)}
                onMouseLeave={() => onCancelPrefetchTable(entry.name)}
                onFocus={() => onPrefetchTable(entry.name)}
                onBlur={() => onCancelPrefetchTable(entry.name)}
                onClick={() => onSelectTable(entry.name)}
                className={`flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
                  selectedTable === entry.name
                    ? 'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)'
                    : ''
                }`}
              >
                {entry.type === 'view' ? (
                  <Eye className="size-4 shrink-0" />
                ) : (
                  <Table2 className="size-4 shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                {entry.rowEstimate >= 0 ? (
                  <span className="shrink-0 text-xs text-(--shell-foreground)/50">
                    ~{formatCount(entry.rowEstimate, i18n.language)}
                  </span>
                ) : null}
              </Button>
            ))
          )}
          {!tablesPending && tablesError === null && visibleEntries.length === 0 ? (
            <div className="grid gap-1.5 px-2 py-1">
              <p className="text-xs text-(--shell-foreground)/50">
                {tableSearch.trim()
                  ? i18n.t('panelUx.noTablesMatch', { query: tableSearch.trim() })
                  : i18n.t('panelUx.noTablesInSchema')}
              </p>
              {tableSearch.trim() ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 justify-self-start px-1.5 text-xs"
                  onClick={() => onTableSearchChange('')}
                >
                  {i18n.t('panelUx.clearSearch')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 justify-self-start px-1.5 text-xs"
                  onClick={onCreateTable}
                >
                  <Plus className="size-3.5" /> New table
                </Button>
              )}
            </div>
          ) : null}
          {hiddenInternal > 0 ? (
            <p className="px-2 py-1 text-xs text-(--shell-foreground)/50">
              {hiddenInternal} app-internal table
              {hiddenInternal === 1 ? '' : 's'} hidden — enable in Settings → Database.
            </p>
          ) : null}
        </div>
      </aside>
      <div
        className="w-1 shrink-0 cursor-col-resize touch-none hover:bg-(--shell-accent)"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const startX = event.clientX;
          const aside = event.currentTarget.previousElementSibling as HTMLElement | null;
          const startWidth = width;
          const widthAt = (clientX: number) =>
            Math.min(420, Math.max(160, startWidth + clientX - startX));
          beginPointerDrag(event.currentTarget, event.pointerId, {
            onMove: (clientX) => {
              if (aside) aside.style.width = `${widthAt(clientX)}px`;
            },
            onEnd: (clientX) => {
              if (aside) aside.style.width = '';
              onWidthChange(widthAt(clientX));
            },
            onCancel: () => {
              if (aside) aside.style.width = '';
            },
          });
        }}
      />
    </>
  );
}
