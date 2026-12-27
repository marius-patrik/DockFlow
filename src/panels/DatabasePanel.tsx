import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { flexRender } from '@tanstack/react-table';
import {
  getCoreRowModel,
  type LegacyColumnDef,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import { ArrowUpDown, Eraser, KeyRound, Link2, Table2, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Database,
  Database as DatabaseAnimated,
  Eye,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  RefreshCw,
  Search,
  SquarePen,
} from '@/components/AnimatedIcon';
import {
  isUnauthorized,
  PanelEmpty,
  PanelError,
  PanelLoading,
  SignInRequired,
} from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { readClipboardText, registerClipboardProvider, writeClipboardText } from '@/lib/clipboard';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { registerMonacoClipboard, useMonacoOptions, useMonacoTheme } from '@/lib/monaco';
import { useOmnibarContribution } from '@/lib/omnibar';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

type Row = Record<string, unknown>;

interface ColumnMeta {
  name: string;
  type: string;
  nullable: boolean;
  default: string | null;
  primaryKey: boolean;
  foreignKey: string | null;
}

type Engine = 'postgres' | 'mysql' | 'sqlite';

const COLUMN_TYPES: Record<Engine, readonly string[]> = {
  postgres: [
    'text',
    'varchar',
    'integer',
    'bigint',
    'boolean',
    'timestamptz',
    'date',
    'numeric',
    'uuid',
    'jsonb',
    'serial',
    'bigserial',
  ],
  mysql: [
    'text',
    'varchar',
    'integer',
    'bigint',
    'boolean',
    'datetime',
    'date',
    'decimal',
    'json',
    'serial',
    'bigserial',
  ],
  sqlite: ['text', 'integer', 'real', 'blob', 'numeric', 'boolean', 'datetime', 'json', 'serial'],
};

type ColumnType =
  | 'text'
  | 'varchar'
  | 'integer'
  | 'bigint'
  | 'boolean'
  | 'timestamptz'
  | 'datetime'
  | 'date'
  | 'numeric'
  | 'decimal'
  | 'real'
  | 'blob'
  | 'uuid'
  | 'jsonb'
  | 'json'
  | 'serial'
  | 'bigserial';

interface SavedConnection {
  id: number;
  name: string;
  engine: Engine;
  host: string | null;
  port: number | null;
  database: string | null;
  username: string | null;
  hasPassword: boolean;
  ssl: boolean;
  filePath: string | null;
}

interface NewColumn {
  name: string;
  type: ColumnType;
  nullable: boolean;
  primaryKey: boolean;
  default: string;
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** Parse a text draft back into a typed value for the column. */
function parseValue(column: ColumnMeta, draft: string, isNull: boolean): unknown {
  if (isNull) return null;
  const type = column.type.toLowerCase();
  if (type.includes('bool')) return draft === 'true';
  if (type.includes('int') || type.includes('numeric') || type.includes('double')) {
    const parsed = Number(draft);
    return Number.isNaN(parsed) ? draft : parsed;
  }
  if (type.includes('json')) {
    try {
      return JSON.parse(draft);
    } catch {
      return draft;
    }
  }
  return draft;
}

function draftOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}

function useInvalidateDb() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries(trpc.db.pathFilter());
}

function mutationToast<T>(label: string, invalidate: () => Promise<unknown>) {
  return {
    onSuccess: async (_data: T) => {
      toast.add({ title: label });
      await invalidate();
    },
    onError: (error: { message: string }) =>
      toast.add({ title: `${label} failed`, description: error.message }),
  };
}

interface ConfirmState {
  title: string;
  description: string;
  actionLabel: string;
  run: () => void;
}

export function DatabasePanel() {
  const { t } = useTranslation();
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();

  const [connectionId, setConnectionId] = useState<number | null>(() => {
    const stored = localStorage.getItem('dockflow-db-connection');
    return stored ? Number(stored) || null : null;
  });
  const [connectionDialog, setConnectionDialog] = useState<
    { mode: 'create' } | { mode: 'edit'; connection: SavedConnection } | null
  >(null);
  const [schema, setSchema] = useState('public');
  const [table, setTable] = useState<string | null>(null);
  const [confirm, setConfirmState] = useState<ConfirmState | null>(null);
  const setConfirm = (next: ConfirmState | null) => {
    if (next && !confirmDestructiveEnabled()) next.run();
    else setConfirmState(next);
  };
  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [tab, setTab] = useState('rows');
  const [tableSearch, setTableSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(
    () => localStorage.getItem('dockflow-db-sidebar') !== 'closed',
  );
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const stored = Number(localStorage.getItem('dockflow-db-sidebar-width'));
    return stored >= 160 && stored <= 420 ? stored : 220;
  });
  const toggleDbSidebar = () =>
    setSidebarOpen((open) => {
      localStorage.setItem('dockflow-db-sidebar', open ? 'closed' : 'open');
      return !open;
    });

  const connections = useQuery({
    ...trpc.db.connections.list.queryOptions(),
    enabled: Boolean(session),
  });
  const savedConnections = (connections.data?.connections ?? []) as SavedConnection[];
  const activeConnection = savedConnections.find((entry) => entry.id === connectionId) ?? null;
  const engine: Engine = activeConnection?.engine ?? 'postgres';

  const schemas = useQuery({
    ...trpc.db.schemas.queryOptions({ connectionId }),
    enabled: Boolean(session),
  });
  const showInternalTables = useSetting<boolean>('database.showInternalTables');
  const tables = useQuery({
    ...trpc.db.tables.queryOptions({ connectionId, schema }),
    enabled: Boolean(session) && (schemas.data?.schemas.includes(schema) ?? false),
  });
  // Refetch when the reveal setting flips (server enforces it).
  const previousShowInternalTables = useRef(showInternalTables);
  useEffect(() => {
    if (previousShowInternalTables.current === showInternalTables) return;
    previousShowInternalTables.current = showInternalTables;
    void invalidate();
  }, [showInternalTables, invalidate]);

  const switchConnection = (id: number | null) => {
    setConnectionId(id);
    if (id) localStorage.setItem('dockflow-db-connection', String(id));
    else localStorage.removeItem('dockflow-db-connection');
    setTable(null);
    const next = savedConnections.find((entry) => entry.id === id);
    setSchema(
      next?.engine === 'sqlite'
        ? 'main'
        : next?.engine === 'mysql'
          ? (next.database ?? '')
          : 'public',
    );
  };

  const dropTable = useMutation(
    trpc.db.dropTable.mutationOptions({
      ...mutationToast('Table dropped', invalidate),
      onSuccess: async () => {
        setTable(null);
        toast.add({ title: 'Table dropped' });
        await invalidate();
      },
    }),
  );
  const truncateTable = useMutation(
    trpc.db.truncateTable.mutationOptions(mutationToast('Table truncated', invalidate)),
  );
  const renameTable = useMutation(
    trpc.db.renameTable.mutationOptions({
      ...mutationToast('Table renamed', invalidate),
      onSuccess: async (data, variables) => {
        setTable(variables.newName);
        setRenameTarget(null);
        toast.add({ title: 'Table renamed' });
        await invalidate();
        return data;
      },
    }),
  );

  const tableEntries = tables.data?.tables ?? [];
  const dbTableRequest = useAppStore((state) => state.dbTableRequest);
  // biome-ignore lint/correctness/useExhaustiveDependencies: react to request nonce only
  useEffect(() => {
    if (!dbTableRequest) return;
    switchConnection(null);
    setSchema(dbTableRequest.schema);
    setTable(dbTableRequest.table);
    setTab('rows');
  }, [dbTableRequest?.nonce]);
  // Omnibar: table/schema search, controlled by the sidebar table filter.
  // Submit opens the first matching table; SQL-looking input jumps to the
  // SQL tab (its editor state is local to SqlTab, query is not injected).
  useOmnibarContribution('data', {
    placeholder: t('omnibar.databasePlaceholder', { defaultValue: 'Search tables…' }),
    modeLabel: t('database'),
    icon: DatabaseAnimated,
    value: tableSearch,
    disabled: !session,
    emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No tables match' }),
    onChange: setTableSearch,
    suggestions: (query) => {
      const needle = query.trim().toLowerCase();
      const tableSuggestions = tableEntries
        .filter((entry) => !needle || entry.name.toLowerCase().includes(needle))
        .slice(0, 12)
        .map((entry) => ({
          id: `db-table:${schema}.${entry.name}`,
          label: entry.name,
          description: `${schema}${entry.type === 'view' ? ' · view' : ''}${
            entry.rowEstimate >= 0 ? ` · ~${entry.rowEstimate.toLocaleString()} rows` : ''
          }`,
          icon: List,
          group: 'Tables',
          onSelect: () => {
            setTable(entry.name);
            setTab('rows');
            setTableSearch('');
          },
        }));
      const schemaSuggestions = (schemas.data?.schemas ?? [])
        .filter((name) => name !== schema && (!needle || name.toLowerCase().includes(needle)))
        .map((name) => ({
          id: `db-schema:${name}`,
          label: name,
          icon: DatabaseAnimated,
          group: 'Schemas',
          onSelect: () => {
            setSchema(name);
            setTable(null);
            setTableSearch('');
          },
        }));
      return [...tableSuggestions, ...schemaSuggestions];
    },
    onSubmit: (value) => {
      const trimmed = value.trim();
      if (/^(select|insert|update|delete|with)\b/i.test(trimmed)) {
        setTab('sql');
        setTableSearch('');
        return;
      }
      const match = tableEntries.find((entry) =>
        entry.name.toLowerCase().includes(trimmed.toLowerCase()),
      );
      if (match) {
        setTable(match.name);
        setTab('rows');
        setTableSearch('');
      }
    },
  });

  useContextActions(['db-table'], (target) => {
    const name = target.payload.name;
    if (!name) return null;
    return [
      { id: 'db.table.open', label: 'Open', icon: Table2, onSelect: () => setTable(name) },
      {
        id: 'db.table.rename',
        label: 'Rename…',
        icon: SquarePen,
        onSelect: () => {
          setRenameTarget(name);
          setRenameValue(name);
        },
      },
      {
        id: 'db.table.copy-name',
        label: 'Copy table name',
        onSelect: () => void writeClipboardText(name, { source: 'Table name' }),
      },
      {
        id: 'db.table.truncate',
        label: 'Truncate…',
        icon: Eraser,
        onSelect: () =>
          setConfirm({
            title: `Truncate ${name}?`,
            description: 'All rows will be deleted. This cannot be undone.',
            actionLabel: 'Truncate',
            run: () => truncateTable.mutate({ connectionId, schema, table: name }),
          }),
      },
      {
        id: 'db.table.drop',
        label: 'Drop…',
        icon: Trash2,
        destructive: true,
        separatorBefore: true,
        onSelect: () =>
          setConfirm({
            title: `Drop ${name}?`,
            description:
              'The table and all its data will be permanently deleted. This cannot be undone.',
            actionLabel: 'Drop table',
            run: () => dropTable.mutate({ connectionId, schema, table: name }),
          }),
      },
    ];
  });

  useToolbarContributions('data', {
    menus: {
      view: [
        {
          id: 'db.view',
          label: 'Database view',
          submenu: [
            {
              id: 'db.view.rows',
              label: 'Rows',
              checked: tab === 'rows',
              onSelect: () => setTab('rows'),
            },
            {
              id: 'db.view.structure',
              label: 'Structure',
              checked: tab === 'structure',
              onSelect: () => setTab('structure'),
            },
            {
              id: 'db.view.sql',
              label: 'SQL',
              checked: tab === 'sql',
              onSelect: () => setTab('sql'),
            },
          ],
        },
      ],
      panel: {
        label: 'Database',
        items: [
          {
            id: 'db.connection',
            label: activeConnection
              ? `Connection: ${activeConnection.name} (${engine})`
              : 'Connection: Dockflow (built-in)',
            icon: Link2,
            submenu: [
              {
                id: 'db.connection.builtin',
                label: 'Dockflow (built-in) · postgres',
                checked: connectionId === null,
                onSelect: () => switchConnection(null),
              },
              ...savedConnections.map((entry) => ({
                id: `db.connection.${entry.id}`,
                label: `${entry.name} · ${entry.engine}`,
                checked: connectionId === entry.id,
                onSelect: () => switchConnection(entry.id),
              })),
            ],
          },
          {
            id: 'db.connection.add',
            label: 'Add connection…',
            icon: Plus,
            disabled: !session,
            onSelect: () => setConnectionDialog({ mode: 'create' }),
          },
          {
            id: 'db.connection.edit',
            label: 'Edit connection…',
            icon: SquarePen,
            disabled: !activeConnection,
            onSelect: () =>
              activeConnection &&
              setConnectionDialog({ mode: 'edit', connection: activeConnection }),
          },
          {
            id: 'db.schema',
            label: `Schema: ${schema}`,
            icon: Database,
            separatorBefore: true,
            submenu: (schemas.data?.schemas ?? [schema]).map((name) => ({
              id: `db.schema.${name}`,
              label: name,
              checked: schema === name,
              onSelect: () => {
                setSchema(name);
                setTable(null);
              },
            })),
          },
          {
            id: 'db.tables',
            label: table ? `Table: ${table}` : 'Tables',
            icon: Table2,
            submenu:
              tableEntries.length > 0
                ? tableEntries.map((entry) => ({
                    id: `db.table.${entry.name}`,
                    label: `${entry.name}${entry.type === 'view' ? ' (view)' : ''}${
                      entry.rowEstimate >= 0 ? ` · ~${entry.rowEstimate.toLocaleString()} rows` : ''
                    }`,
                    checked: table === entry.name,
                    submenu: [
                      {
                        id: `db.table.${entry.name}.open`,
                        label: 'Open',
                        onSelect: () => setTable(entry.name),
                      },
                      {
                        id: `db.table.${entry.name}.rename`,
                        label: 'Rename…',
                        onSelect: () => {
                          setRenameTarget(entry.name);
                          setRenameValue(entry.name);
                        },
                      },
                      {
                        id: `db.table.${entry.name}.truncate`,
                        label: 'Truncate…',
                        onSelect: () =>
                          setConfirm({
                            title: `Truncate ${entry.name}?`,
                            description: 'All rows will be deleted. This cannot be undone.',
                            actionLabel: 'Truncate',
                            run: () =>
                              truncateTable.mutate({ connectionId, schema, table: entry.name }),
                          }),
                      },
                      {
                        id: `db.table.${entry.name}.drop`,
                        label: 'Drop…',
                        destructive: true,
                        separatorBefore: true,
                        onSelect: () =>
                          setConfirm({
                            title: `Drop ${entry.name}?`,
                            description:
                              'The table and all its data will be permanently deleted. This cannot be undone.',
                            actionLabel: 'Drop table',
                            run: () =>
                              dropTable.mutate({ connectionId, schema, table: entry.name }),
                          }),
                      },
                    ],
                  }))
                : [{ id: 'db.tables.empty', label: 'No tables', disabled: true }],
          },
          {
            id: 'db.new-table',
            label: 'New table…',
            icon: Plus,
            disabled: !session,
            onSelect: () => setCreateOpen(true),
          },
          {
            id: 'db.refresh',
            label: 'Refresh',
            icon: RefreshCw,
            separatorBefore: true,
            disabled: !session,
            onSelect: () => void invalidate(),
          },
        ],
      },
    },
    context: [
      {
        id: 'db.new-table',
        label: 'New table…',
        icon: Plus,
        disabled: !session,
        onSelect: () => setCreateOpen(true),
      },
      {
        id: 'db.refresh',
        label: 'Refresh',
        icon: RefreshCw,
        disabled: !session,
        onSelect: () => void invalidate(),
      },
    ],
    actions: [
      {
        id: 'db.toggle-sidebar',
        label: sidebarOpen ? 'Hide tables sidebar' : 'Show tables sidebar',
        icon: sidebarOpen ? PanelLeftClose : PanelLeftOpen,
        onSelect: toggleDbSidebar,
      },
      {
        id: 'db.new-table',
        label: 'New table',
        icon: Plus,
        disabled: !session,
        onSelect: () => setCreateOpen(true),
      },
      {
        id: 'db.refresh',
        label: 'Refresh database',
        icon: RefreshCw,
        disabled: !session,
        onSelect: () => void invalidate(),
      },
    ],
    status: [
      {
        id: 'db.current',
        label: `${activeConnection?.name ?? 'Dockflow'} (${engine}) · ${schema}${table ? `.${table}` : ''}`,
        icon: Database,
      },
    ],
  });

  if (isPending) return <PanelLoading label="Loading database…" />;
  if (!session || isUnauthorized(schemas.error)) return <SignInRequired />;
  if (schemas.error) {
    return (
      <PanelError
        title="Database unavailable"
        error={schemas.error}
        onRetry={() => void schemas.refetch()}
      />
    );
  }

  return (
    <div className="flex h-full bg-(--main-background)">
      {sidebarOpen ? (
        <>
          <aside
            className="flex shrink-0 flex-col bg-(--shell-background) text-(--shell-foreground)"
            style={{ width: sidebarWidth }}
          >
            <div className="flex shrink-0 flex-col gap-1.5 p-2 pb-1">
              <div className="flex items-center gap-1">
                <Select
                  value={connectionId === null ? 'builtin' : String(connectionId)}
                  onValueChange={(value) =>
                    switchConnection(value === 'builtin' ? null : Number(value))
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
                    onClick={() => setConnectionDialog({ mode: 'create' })}
                  >
                    <Plus />
                  </Button>
                </Tip>
                {activeConnection ? (
                  <Tip content="Edit connection">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() =>
                        setConnectionDialog({ mode: 'edit', connection: activeConnection })
                      }
                    >
                      <SquarePen />
                    </Button>
                  </Tip>
                ) : null}
                <Tip content="Hide tables sidebar">
                  <Button size="icon-sm" variant="ghost" onClick={toggleDbSidebar}>
                    <PanelLeftClose />
                  </Button>
                </Tip>
              </div>
              <Select
                value={schema}
                onValueChange={(value) => {
                  setSchema(String(value));
                  setTable(null);
                }}
              >
                <SelectTrigger className="h-7 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(schemas.data?.schemas ?? [schema]).map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={tableSearch}
                  onChange={(event) => setTableSearch(event.target.value)}
                  placeholder="Search tables…"
                  className="h-7 pl-7 text-xs"
                />
              </div>
            </div>
            <div className="flex shrink-0 items-center justify-between px-2.5 pt-1 pb-0.5">
              <span className="text-xs font-medium text-(--shell-foreground)/70">Tables</span>
              <span className="flex items-center gap-0.5">
                <Tip content="Refresh">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="size-6"
                    onClick={() => void invalidate()}
                  >
                    <RefreshCw className="size-3.5" />
                  </Button>
                </Tip>
                <Tip content="New table">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="size-6"
                    onClick={() => setCreateOpen(true)}
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </Tip>
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
              {tables.isPending ? (
                <div role="status" aria-label="Loading tables" className="grid gap-2 p-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : tables.isError ? (
                <div className="p-1">
                  <PanelError
                    title="Could not load tables"
                    error={tables.error}
                    onRetry={() => void tables.refetch()}
                  />
                </div>
              ) : (
                tableEntries
                  .filter((entry) =>
                    entry.name.toLowerCase().includes(tableSearch.trim().toLowerCase()),
                  )
                  .map((entry) => (
                    <button
                      key={entry.name}
                      type="button"
                      {...ctxAttrs('db-table', { name: entry.name, label: entry.name })}
                      onClick={() => setTable(entry.name)}
                      className={`flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
                        table === entry.name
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
                          ~{entry.rowEstimate.toLocaleString()}
                        </span>
                      ) : null}
                    </button>
                  ))
              )}
              {!tables.isPending &&
              !tables.isError &&
              tableEntries.filter((entry) =>
                entry.name.toLowerCase().includes(tableSearch.trim().toLowerCase()),
              ).length === 0 ? (
                <div className="grid gap-1.5 px-2 py-1">
                  <p className="text-xs text-(--shell-foreground)/50">
                    {tableSearch.trim()
                      ? `No tables match “${tableSearch.trim()}”.`
                      : 'No tables in this schema yet.'}
                  </p>
                  {tableSearch.trim() ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 justify-self-start px-1.5 text-xs"
                      onClick={() => setTableSearch('')}
                    >
                      Clear search
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 justify-self-start px-1.5 text-xs"
                      onClick={() => setCreateOpen(true)}
                    >
                      <Plus className="size-3.5" /> New table
                    </Button>
                  )}
                </div>
              ) : null}
              {(tables.data?.hiddenInternal ?? 0) > 0 ? (
                <p className="px-2 py-1 text-xs text-(--shell-foreground)/50">
                  {tables.data?.hiddenInternal} app-internal table
                  {tables.data?.hiddenInternal === 1 ? '' : 's'} hidden — enable in Settings →
                  Database.
                </p>
              ) : null}
            </div>
          </aside>
          <div
            className="w-1 shrink-0 cursor-col-resize touch-none hover:bg-(--shell-accent)"
            onPointerDown={(event) => {
              const startX = event.clientX;
              const startWidth = sidebarWidth;
              const move = (moveEvent: PointerEvent) => {
                const next = Math.min(420, Math.max(160, startWidth + moveEvent.clientX - startX));
                setSidebarWidth(next);
                localStorage.setItem('dockflow-db-sidebar-width', String(next));
              };
              const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
              };
              window.addEventListener('pointermove', move);
              window.addEventListener('pointerup', up);
            }}
          />
        </>
      ) : (
        <div className="flex shrink-0 flex-col bg-(--shell-background) p-1">
          <Tip content="Show tables sidebar">
            <Button size="icon-sm" variant="ghost" onClick={toggleDbSidebar}>
              <PanelLeftOpen />
            </Button>
          </Tip>
        </div>
      )}
      <section className="flex min-w-0 flex-1 flex-col">
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(String(value))}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsContent value="rows" className="min-h-0 flex-1">
            {table ? (
              <RowsTab
                key={`${connectionId}.${schema}.${table}`}
                connectionId={connectionId}
                schema={schema}
                table={table}
              />
            ) : (
              <PanelEmpty
                icon={<Database className="size-6" />}
                title="No table selected"
                description="Pick a table from the tables sidebar, or run SQL in the SQL tab."
              />
            )}
          </TabsContent>
          <TabsContent value="structure" className="min-h-0 flex-1">
            {table ? (
              <StructureTab
                key={`${connectionId}.${schema}.${table}`}
                connectionId={connectionId}
                engine={engine}
                schema={schema}
                table={table}
              />
            ) : (
              <PanelEmpty
                icon={<Database className="size-6" />}
                title="No table selected"
                description="Pick a table from the tables sidebar."
              />
            )}
          </TabsContent>
          <TabsContent value="sql" className="min-h-0 flex-1">
            <SqlTab connectionId={connectionId} engine={engine} />
          </TabsContent>
        </Tabs>
      </section>

      {connectionDialog ? (
        <ConnectionDialog
          key={connectionDialog.mode === 'edit' ? connectionDialog.connection.id : 'new'}
          initial={connectionDialog.mode === 'edit' ? connectionDialog.connection : null}
          onClose={() => setConnectionDialog(null)}
          onSaved={(id) => {
            setConnectionDialog(null);
            switchConnection(id);
          }}
          onDeleted={() => {
            setConnectionDialog(null);
            switchConnection(null);
          }}
        />
      ) : null}

      <CreateTableDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        connectionId={connectionId}
        engine={engine}
        schema={schema}
        onCreated={(name) => setTable(name)}
      />

      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename table</DialogTitle>
            <DialogDescription>
              Rename {renameTarget} in schema {schema}.
            </DialogDescription>
          </DialogHeader>
          <Input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!renameValue.trim() || renameTable.isPending}
              onClick={() =>
                renameTarget &&
                renameTable.mutate({
                  connectionId,
                  schema,
                  table: renameTarget,
                  newName: renameValue.trim(),
                })
              }
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirmState(null)} />
    </div>
  );
}

function ConfirmDialog({
  confirm,
  onClose,
}: {
  confirm: ConfirmState | null;
  onClose: () => void;
}) {
  return (
    <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
          <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              confirm?.run();
              onClose();
            }}
          >
            {confirm?.actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RowsTab({
  connectionId,
  schema,
  table,
}: {
  connectionId: number | null;
  schema: string;
  table: string;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [orderBy, setOrderBy] = useState<string | undefined>(undefined);
  const [orderDir, setOrderDir] = useState<'asc' | 'desc'>('asc');
  const [filter, setFilter] = useState('');
  const [appliedFilter, setAppliedFilter] = useState('');
  const [editing, setEditing] = useState<{ row: Row; column: string; draft: string } | null>(null);
  const [focusedCell, setFocusedCell] = useState<{ row: Row; column: string } | null>(null);
  const [rowForm, setRowForm] = useState<{ mode: 'insert' } | { mode: 'edit'; row: Row } | null>(
    null,
  );
  const [confirm, setConfirmState] = useState<ConfirmState | null>(null);
  const setConfirm = (next: ConfirmState | null) => {
    if (next && !confirmDestructiveEnabled()) next.run();
    else setConfirmState(next);
  };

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
    }),
  );

  const updateRow = useMutation(
    trpc.db.updateRow.mutationOptions(mutationToast('Row updated', invalidate)),
  );
  const deleteRow = useMutation(
    trpc.db.deleteRow.mutationOptions(mutationToast('Row deleted', invalidate)),
  );

  const columnsMeta = useMemo(() => meta.data?.columns ?? [], [meta.data]);
  const pkColumns = columnsMeta.filter((column) => column.primaryKey).map((c) => c.name);
  const hasPk = pkColumns.length > 0;
  const rows = useMemo(() => rowsQuery.data?.rows ?? [], [rowsQuery.data]);
  const total = rowsQuery.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  const pkOf = (row: Row): Row => Object.fromEntries(pkColumns.map((name) => [name, row[name]]));

  const saveCell = () => {
    if (!editing) return;
    const column = columnsMeta.find((entry) => entry.name === editing.column);
    if (!column) return;
    updateRow.mutate({
      connectionId,
      schema,
      table,
      pk: pkOf(editing.row),
      values: { [editing.column]: parseValue(column, editing.draft, false) },
    });
    setEditing(null);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: cell closures capture editing/order state via listed deps
  const columns = useMemo<LegacyColumnDef<Row>[]>(
    () => [
      ...columnsMeta.map(
        (column): LegacyColumnDef<Row> => ({
          id: column.name,
          accessorKey: column.name,
          header: () => (
            <Tip content={`${column.type}${column.primaryKey ? ' · primary key' : ''}`}>
              <button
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
              </button>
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
                    if (event.key === 'Enter') saveCell();
                    if (event.key === 'Escape') setEditing(null);
                  }}
                  onBlur={saveCell}
                  className="h-7 min-w-32 font-mono text-xs"
                />
              );
            }
            return (
              <Tip content={formatValue(value)}>
                <button
                  type="button"
                  data-db-cell-value={value === null ? '' : formatValue(value)}
                  data-db-cell-column={column.name}
                  data-db-cell-row={row.index}
                  className={`block max-w-72 truncate text-left font-mono text-xs ${
                    value === null ? 'text-muted-foreground italic' : ''
                  }`}
                  onClick={() => setFocusedCell({ row: row.original, column: column.name })}
                  onDoubleClick={() => {
                    if (hasPk) {
                      setEditing({ row: row.original, column: column.name, draft: draftOf(value) });
                    }
                  }}
                >
                  {formatValue(value)}
                </button>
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
                variant="ghost"
                className="size-7"
                disabled={!hasPk}
                onClick={() => setRowForm({ mode: 'edit', row: row.original })}
              >
                <SquarePen className="size-3.5" />
              </Button>
            </Tip>
            <Tip content={hasPk ? 'Delete row' : 'No primary key — delete via SQL'}>
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                disabled={!hasPk}
                onClick={() =>
                  setConfirm({
                    title: 'Delete row?',
                    description: `Delete the row with ${pkColumns
                      .map((name) => `${name} = ${formatValue(row.original[name])}`)
                      .join(', ')}?`,
                    actionLabel: 'Delete',
                    run: () =>
                      deleteRow.mutate({ connectionId, schema, table, pk: pkOf(row.original) }),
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
    [columnsMeta, editing, orderBy, orderDir, rows],
  );

  const grid = useLegacyTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });

  // Clipboard context for grid cells: copy cell value, paste into cell
  // (opens inline edit with the pasted draft), copy row as TSV.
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
      extraItems: [
        {
          id: 'db.copy-row',
          label: 'Copy row (TSV)',
          onSelect: () => {
            const active = document.activeElement as HTMLElement | null;
            const cell = cellOf(active);
            const row = rows[Number(cell?.dataset.dbCellRow ?? 0)];
            if (row) {
              void writeClipboardText(
                columnsMeta.map((column) => formatValue(row[column.name])).join('\t'),
                { source: `Database ${table} row` },
              );
            }
          },
        },
      ],
    });
  }, [rows, columnsMeta, hasPk, table]);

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
      {
        id: 'db.row.copy-tsv',
        label: 'Copy row (TSV)',
        onSelect: () =>
          void writeClipboardText(columnsMeta.map((col) => formatValue(row[col.name])).join('\t'), {
            source: `Database ${table} row`,
          }),
      },
      {
        id: 'db.row.copy-json',
        label: 'Copy row (JSON)',
        onSelect: () =>
          void writeClipboardText(JSON.stringify(row, null, 2), {
            source: `Database ${table} row`,
          }),
      },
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
            {
              id: 'db.row.copy-tsv',
              label: 'Copy row (TSV)',
              onSelect: () =>
                void writeClipboardText(
                  columnsMeta.map((col) => formatValue(focusedCell.row[col.name])).join('\t'),
                  { source: `Database ${table} row` },
                ),
            },
            {
              id: 'db.row.copy-json',
              label: 'Copy row (JSON)',
              onSelect: () =>
                void writeClipboardText(JSON.stringify(focusedCell.row, null, 2), {
                  source: `Database ${table} row`,
                }),
            },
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
                        actionLabel: 'Delete',
                        run: () =>
                          deleteRow.mutate({
                            connectionId,
                            schema,
                            table,
                            pk: pkOf(focusedCell.row),
                          }),
                      }),
                  },
                ]
              : []),
          ],
        }
      : null,
  );

  useToolbarContributions('data', {
    menus: {
      panel: {
        label: 'Database',
        items: [
          {
            id: 'db.insert-row',
            label: 'Insert row…',
            icon: Plus,
            separatorBefore: true,
            onSelect: () => setRowForm({ mode: 'insert' }),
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
        {!hasPk && columnsMeta.length > 0 ? (
          <span className="text-xs text-muted-foreground">
            No primary key: inline edit/delete disabled, use SQL.
          </span>
        ) : null}
        <span className="ml-auto text-xs text-muted-foreground">{total.toLocaleString()} rows</span>
      </div>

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
                    {appliedFilter
                      ? `No rows match “${appliedFilter}”.`
                      : 'This table is empty. Insert a row from the toolbar.'}
                    {appliedFilter ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-2 h-6 px-1.5 text-xs"
                        onClick={() => {
                          setFilter('');
                          setAppliedFilter('');
                          setPage(0);
                        }}
                      >
                        Clear filter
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
            variant="ghost"
            className="size-8"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            size="icon"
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

function RowFormDialog({
  connectionId,
  schema,
  table,
  columns,
  initial,
  onClose,
}: {
  connectionId: number | null;
  schema: string;
  table: string;
  columns: ColumnMeta[];
  initial: Row | null;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(columns.map((column) => [column.name, draftOf(initial?.[column.name])])),
  );
  const [nulls, setNulls] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      columns.map((column) => [column.name, initial ? initial[column.name] === null : false]),
    ),
  );
  const [omit, setOmit] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(columns.map((column) => [column.name, !initial && column.default !== null])),
  );

  const insertRow = useMutation(
    trpc.db.insertRow.mutationOptions({
      ...mutationToast('Row inserted', invalidate),
      onSuccess: async () => {
        onClose();
        toast.add({ title: 'Row inserted' });
        await invalidate();
      },
    }),
  );
  const updateRow = useMutation(
    trpc.db.updateRow.mutationOptions({
      ...mutationToast('Row updated', invalidate),
      onSuccess: async () => {
        onClose();
        toast.add({ title: 'Row updated' });
        await invalidate();
      },
    }),
  );

  const submit = () => {
    const values: Row = {};
    for (const column of columns) {
      if (!initial && omit[column.name]) continue;
      values[column.name] = parseValue(column, drafts[column.name] ?? '', nulls[column.name]);
    }
    if (initial) {
      const pk = Object.fromEntries(
        columns.filter((c) => c.primaryKey).map((c) => [c.name, initial[c.name]]),
      );
      updateRow.mutate({
        connectionId,
        schema,
        table,
        pk,
        values,
      });
    } else {
      insertRow.mutate({ connectionId, schema, table, values });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit row' : 'Insert row'}</DialogTitle>
          <DialogDescription>
            {schema}.{table}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {columns.map((column) => (
            <div key={column.name} className="grid gap-1">
              <Label className="flex items-center gap-2">
                {column.primaryKey ? <KeyRound className="size-3" /> : null}
                {column.name}
                <span className="text-xs font-normal text-muted-foreground">
                  {column.type}
                  {column.nullable ? '' : ' · not null'}
                  {column.default ? ` · default ${column.default}` : ''}
                </span>
              </Label>
              <div className="flex items-center gap-3">
                {column.type.toLowerCase().includes('bool') ? (
                  <Select
                    value={drafts[column.name] || 'false'}
                    onValueChange={(value) =>
                      value && setDrafts({ ...drafts, [column.name]: value })
                    }
                  >
                    <SelectTrigger className="h-8 flex-1">
                      <SelectValue placeholder="false" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">true</SelectItem>
                      <SelectItem value="false">false</SelectItem>
                    </SelectContent>
                  </Select>
                ) : column.type.toLowerCase().includes('json') ? (
                  <Textarea
                    value={drafts[column.name] ?? ''}
                    onChange={(event) =>
                      setDrafts({ ...drafts, [column.name]: event.target.value })
                    }
                    className="flex-1 font-mono text-xs"
                    rows={3}
                  />
                ) : (
                  <Input
                    value={drafts[column.name] ?? ''}
                    onChange={(event) =>
                      setDrafts({ ...drafts, [column.name]: event.target.value })
                    }
                    className="h-8 flex-1 font-mono text-xs"
                  />
                )}
                {column.nullable ? (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Checkbox
                      checked={nulls[column.name]}
                      onCheckedChange={(checked) =>
                        setNulls({ ...nulls, [column.name]: checked === true })
                      }
                    />
                    NULL
                  </span>
                ) : null}
                {!initial && column.default !== null ? (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Checkbox
                      checked={omit[column.name]}
                      onCheckedChange={(checked) =>
                        setOmit({ ...omit, [column.name]: checked === true })
                      }
                    />
                    default
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={insertRow.isPending || updateRow.isPending}>
            {initial ? 'Save row' : 'Insert row'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StructureTab({
  connectionId,
  engine,
  schema,
  table,
}: {
  connectionId: number | null;
  engine: Engine;
  schema: string;
  table: string;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();
  const meta = useQuery(trpc.db.table.queryOptions({ connectionId, schema, table }));
  const [addOpen, setAddOpen] = useState(false);
  const [newColumn, setNewColumn] = useState<NewColumn>({
    name: '',
    type: 'text',
    nullable: true,
    primaryKey: false,
    default: '',
  });
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirm, setConfirmState] = useState<ConfirmState | null>(null);
  const setConfirm = (next: ConfirmState | null) => {
    if (next && !confirmDestructiveEnabled()) next.run();
    else setConfirmState(next);
  };

  const addColumn = useMutation(
    trpc.db.addColumn.mutationOptions({
      ...mutationToast('Column added', invalidate),
      onSuccess: async () => {
        setAddOpen(false);
        toast.add({ title: 'Column added' });
        await invalidate();
      },
    }),
  );
  const dropColumn = useMutation(
    trpc.db.dropColumn.mutationOptions(mutationToast('Column dropped', invalidate)),
  );
  const renameColumn = useMutation(
    trpc.db.renameColumn.mutationOptions({
      ...mutationToast('Column renamed', invalidate),
      onSuccess: async () => {
        setRenameTarget(null);
        toast.add({ title: 'Column renamed' });
        await invalidate();
      },
    }),
  );

  useToolbarContributions('data', {
    menus: {
      panel: {
        label: 'Database',
        items: [
          {
            id: 'db.add-column',
            label: 'Add column…',
            icon: Plus,
            separatorBefore: true,
            onSelect: () => setAddOpen(true),
          },
        ],
      },
    },
    actions: [
      {
        id: 'db.add-column',
        label: 'Add column',
        icon: Plus,
        onSelect: () => setAddOpen(true),
      },
    ],
  });

  if (meta.error) {
    return (
      <PanelError
        title="Could not load structure"
        error={meta.error}
        onRetry={() => void meta.refetch()}
      />
    );
  }
  if (meta.isPending) return <PanelLoading label="Loading structure…" />;

  return (
    <div className="h-full overflow-auto p-3">
      <div className="mb-2 flex items-center">
        <h3 className="text-sm font-medium">Columns</h3>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Nullable</TableHead>
            <TableHead>Default</TableHead>
            <TableHead>Keys</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {meta.data.columns.map((column) => (
            <TableRow key={column.name}>
              <TableCell className="font-mono text-xs">{column.name}</TableCell>
              <TableCell className="font-mono text-xs">{column.type}</TableCell>
              <TableCell>{column.nullable ? 'yes' : 'no'}</TableCell>
              <TableCell className="max-w-56 truncate font-mono text-xs">
                <Tip content={column.default ?? undefined}>
                  <span>{column.default ?? '—'}</span>
                </Tip>
              </TableCell>
              <TableCell>
                <span className="flex gap-1">
                  {column.primaryKey ? (
                    <Badge variant="secondary">
                      <KeyRound className="size-3" /> PK
                    </Badge>
                  ) : null}
                  {column.foreignKey ? (
                    <Tip content={column.foreignKey}>
                      <Badge variant="outline">
                        <Link2 className="size-3" /> {column.foreignKey}
                      </Badge>
                    </Tip>
                  ) : null}
                </span>
              </TableCell>
              <TableCell>
                <span className="flex justify-end gap-1">
                  <Tip content="Rename column">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      onClick={() => {
                        setRenameTarget(column.name);
                        setRenameValue(column.name);
                      }}
                    >
                      <SquarePen className="size-3.5" />
                    </Button>
                  </Tip>
                  <Tip content="Drop column">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      onClick={() =>
                        setConfirm({
                          title: `Drop column ${column.name}?`,
                          description: 'The column and its data will be permanently deleted.',
                          actionLabel: 'Drop column',
                          run: () =>
                            dropColumn.mutate({ connectionId, schema, table, column: column.name }),
                        })
                      }
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </Tip>
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <h3 className="mt-6 mb-2 text-sm font-medium">Indexes</h3>
      {meta.data.indexes.length === 0 ? (
        <p className="text-sm text-muted-foreground">No indexes.</p>
      ) : (
        <div className="grid gap-1">
          {meta.data.indexes.map((index) => (
            <div key={index.name} className="rounded-md border border-border p-2">
              <p className="text-sm font-medium">{index.name}</p>
              <p className="font-mono text-xs break-all text-muted-foreground">
                {index.definition}
              </p>
            </div>
          ))}
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add column</DialogTitle>
            <DialogDescription>
              To {schema}.{table}
            </DialogDescription>
          </DialogHeader>
          <ColumnFields engine={engine} value={newColumn} onChange={setNewColumn} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!newColumn.name.trim() || addColumn.isPending}
              onClick={() =>
                addColumn.mutate({
                  connectionId,
                  schema,
                  table,
                  column: { ...newColumn, name: newColumn.name.trim() },
                })
              }
            >
              Add column
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename column</DialogTitle>
            <DialogDescription>Rename {renameTarget}.</DialogDescription>
          </DialogHeader>
          <Input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!renameValue.trim() || renameColumn.isPending}
              onClick={() =>
                renameTarget &&
                renameColumn.mutate({
                  connectionId,
                  schema,
                  table,
                  column: renameTarget,
                  newName: renameValue.trim(),
                })
              }
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirmState(null)} />
    </div>
  );
}

function ColumnFields({
  engine,
  value,
  onChange,
  showPrimaryKey = true,
}: {
  engine: Engine;
  value: NewColumn;
  onChange: (next: NewColumn) => void;
  showPrimaryKey?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Label>Name</Label>
        <Input
          value={value.name}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
          className="font-mono text-xs"
          placeholder="column_name"
        />
      </div>
      <div className="grid gap-1">
        <Label>Type</Label>
        <Select
          value={value.type}
          onValueChange={(next) => next && onChange({ ...value, type: next as ColumnType })}
        >
          <SelectTrigger className="h-8">
            <SelectValue placeholder={value.type} />
          </SelectTrigger>
          <SelectContent>
            {COLUMN_TYPES[engine].map((type) => (
              <SelectItem key={type} value={type}>
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1">
        <Label>Default (SQL expression, optional)</Label>
        <Input
          value={value.default}
          onChange={(event) => onChange({ ...value, default: event.target.value })}
          className="font-mono text-xs"
          placeholder="now()"
        />
      </div>
      <div className="flex gap-4">
        <span className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={value.nullable}
            onCheckedChange={(checked) => onChange({ ...value, nullable: checked === true })}
          />
          Nullable
        </span>
        {showPrimaryKey ? (
          <span className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={value.primaryKey}
              onCheckedChange={(checked) => onChange({ ...value, primaryKey: checked === true })}
            />
            Primary key
          </span>
        ) : null}
      </div>
    </div>
  );
}

function CreateTableDialog({
  open,
  onOpenChange,
  connectionId,
  engine,
  schema,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connectionId: number | null;
  engine: Engine;
  schema: string;
  onCreated: (name: string) => void;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();
  const [name, setName] = useState('');
  const [columns, setColumns] = useState<NewColumn[]>([
    {
      name: 'id',
      type: engine === 'sqlite' ? 'serial' : 'bigserial',
      nullable: false,
      primaryKey: true,
      default: '',
    },
    { name: '', type: 'text', nullable: true, primaryKey: false, default: '' },
  ]);

  const createTable = useMutation(
    trpc.db.createTable.mutationOptions({
      ...mutationToast('Table created', invalidate),
      onSuccess: async (_data, variables) => {
        onOpenChange(false);
        onCreated(variables.name);
        toast.add({ title: 'Table created' });
        await invalidate();
      },
    }),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create table</DialogTitle>
          <DialogDescription>In schema {schema}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1">
          <Label>Table name</Label>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="font-mono text-xs"
            placeholder="my_table"
          />
        </div>
        <div className="grid gap-4">
          {columns.map((column, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: editable draft rows have no stable id yet
            <div key={index} className="rounded-md border border-border p-3">
              <div className="mb-2 flex items-center">
                <span className="text-xs font-medium text-muted-foreground">
                  Column {index + 1}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="ml-auto size-7"
                  disabled={columns.length === 1}
                  onClick={() => setColumns(columns.filter((_, i) => i !== index))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <ColumnFields
                engine={engine}
                value={column}
                onChange={(next) =>
                  setColumns(columns.map((entry, i) => (i === index ? next : entry)))
                }
              />
            </div>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setColumns([
                ...columns,
                { name: '', type: 'text', nullable: true, primaryKey: false, default: '' },
              ])
            }
          >
            <Plus className="size-4" /> Add column
          </Button>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={
              !name.trim() || columns.some((column) => !column.name.trim()) || createTable.isPending
            }
            onClick={() =>
              createTable.mutate({
                connectionId,
                schema,
                name: name.trim(),
                columns: columns.map((column) => ({ ...column, name: column.name.trim() })),
              })
            }
          >
            Create table
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface QueryResult {
  columns: string[];
  rows: Row[];
  rowCount: number;
  command: string;
  durationMs: number;
}

function SqlTab({ connectionId, engine }: { connectionId: number | null; engine: Engine }) {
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

  const runQuery = useMutation(
    trpc.db.query.mutationOptions({
      onSuccess: async (data) => {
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

  const run = () => {
    if (sql.trim()) runQuery.mutate({ connectionId, sql, readOnly });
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
        ) : result ? (
          <>
            <p className="border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
              {result.command} · {result.rowCount.toLocaleString()} row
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
            icon={<Database className="size-6" />}
            title="No results yet"
            description="Write SQL above and run it. Read-only mode rejects writes at the Postgres level."
          />
        )}
      </div>
    </div>
  );
}

function ConnectionDialog({
  initial,
  onClose,
  onSaved,
  onDeleted,
}: {
  initial: SavedConnection | null;
  onClose: () => void;
  onSaved: (id: number) => void;
  onDeleted: () => void;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();
  const [name, setName] = useState(initial?.name ?? '');
  const [engine, setEngine] = useState<Engine>(initial?.engine ?? 'postgres');
  const [host, setHost] = useState(initial?.host ?? '127.0.0.1');
  const [port, setPort] = useState(
    String(initial?.port ?? (initial?.engine === 'mysql' ? 3306 : 5432)),
  );
  const [database, setDatabase] = useState(initial?.database ?? '');
  const [username, setUsername] = useState(initial?.username ?? '');
  const [password, setPassword] = useState('');
  const [ssl, setSsl] = useState(initial?.ssl ?? false);
  const [filePath, setFilePath] = useState(initial?.filePath ?? 'app.db');
  const [testResult, setTestResult] = useState<string | null>(null);

  const draft = {
    name: name.trim() || 'Untitled',
    engine,
    host: engine === 'sqlite' ? null : host.trim() || null,
    port: engine === 'sqlite' ? null : Number(port) || null,
    database: engine === 'sqlite' ? null : database.trim() || null,
    username: engine === 'sqlite' ? null : username.trim() || null,
    password: password || null,
    ssl,
    filePath: engine === 'sqlite' ? filePath.trim() || null : null,
  };

  const create = useMutation(
    trpc.db.connections.create.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ title: 'Connection saved' });
        await invalidate();
        onSaved(data.connection.id);
      },
      onError: (error) => toast.add({ title: 'Save failed', description: error.message }),
    }),
  );
  const update = useMutation(
    trpc.db.connections.update.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ title: 'Connection saved' });
        await invalidate();
        onSaved(data.connection.id);
      },
      onError: (error) => toast.add({ title: 'Save failed', description: error.message }),
    }),
  );
  const remove = useMutation(
    trpc.db.connections.delete.mutationOptions({
      onSuccess: async () => {
        toast.add({ title: 'Connection deleted' });
        await invalidate();
        onDeleted();
      },
      onError: (error) => toast.add({ title: 'Delete failed', description: error.message }),
    }),
  );
  const test = useMutation(
    trpc.db.connections.test.mutationOptions({
      onSuccess: (data) => setTestResult(`Connected in ${data.durationMs}ms`),
      onError: (error) => setTestResult(`Failed: ${error.message}`),
    }),
  );

  const busy = create.isPending || update.isPending || remove.isPending;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? 'Edit connection' : 'Add connection'}</DialogTitle>
          <DialogDescription>
            Passwords are encrypted server-side and never sent back to the browser. SQLite files
            live in the project data/ directory.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1">
            <Label>Name</Label>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Production"
            />
          </div>
          <div className="grid gap-1">
            <Label>Engine</Label>
            <Select
              value={engine}
              onValueChange={(value) => {
                if (!value) return;
                const next = value as Engine;
                setEngine(next);
                if (next === 'mysql' && port === '5432') setPort('3306');
                if (next === 'postgres' && port === '3306') setPort('5432');
              }}
            >
              <SelectTrigger className="h-8">
                <SelectValue placeholder={engine} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="postgres">Postgres</SelectItem>
                <SelectItem value="mysql">MySQL / MariaDB</SelectItem>
                <SelectItem value="sqlite">SQLite</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {engine === 'sqlite' ? (
            <div className="grid gap-1">
              <Label>File (inside data/)</Label>
              <Input
                value={filePath}
                onChange={(event) => setFilePath(event.target.value)}
                className="font-mono text-xs"
                placeholder="app.db"
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-[1fr_6rem] gap-2">
                <div className="grid gap-1">
                  <Label>Host</Label>
                  <Input value={host} onChange={(event) => setHost(event.target.value)} />
                </div>
                <div className="grid gap-1">
                  <Label>Port</Label>
                  <Input
                    value={port}
                    onChange={(event) => setPort(event.target.value)}
                    inputMode="numeric"
                  />
                </div>
              </div>
              <div className="grid gap-1">
                <Label>Database</Label>
                <Input value={database} onChange={(event) => setDatabase(event.target.value)} />
              </div>
              <div className="grid gap-1">
                <Label>Username</Label>
                <Input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-1">
                <Label>
                  Password{initial?.hasPassword ? ' (leave blank to keep current)' : ''}
                </Label>
                <Input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <span className="flex items-center gap-2 text-sm">
                <Switch id="connection-ssl" checked={ssl} onCheckedChange={setSsl} />
                <Label htmlFor="connection-ssl">SSL</Label>
              </span>
            </>
          )}
          {testResult ? <p className="text-sm text-muted-foreground">{testResult}</p> : null}
        </div>
        <DialogFooter className="flex-wrap gap-2">
          {initial ? (
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => remove.mutate({ id: initial.id })}
            >
              <Trash2 className="size-4" /> Delete
            </Button>
          ) : null}
          <Button
            variant="outline"
            disabled={test.isPending}
            onClick={() => {
              setTestResult(null);
              test.mutate({ draft });
            }}
          >
            {test.isPending ? 'Testing…' : 'Test connection'}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy || !name.trim()}
            onClick={() =>
              initial ? update.mutate({ ...draft, id: initial.id }) : create.mutate(draft)
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
