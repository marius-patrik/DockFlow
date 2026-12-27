import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { flexRender } from '@tanstack/react-table';
import {
  getCoreRowModel,
  type LegacyColumnDef,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Database,
  KeyRound,
  Link2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { isUnauthorized, PanelEmpty, PanelError, SignInRequired } from '@/components/PanelStates';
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
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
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
import { ScrollArea } from '@/components/ui/scroll-area';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import '@/lib/monaco';
import { useTRPC } from '@/lib/trpc';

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
  const [tableFilter, setTableFilter] = useState('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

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
  const tables = useQuery({
    ...trpc.db.tables.queryOptions({ connectionId, schema }),
    enabled: Boolean(session) && (schemas.data?.schemas.includes(schema) ?? false),
  });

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

  if (isPending) return <Skeleton className="m-4 h-40" />;
  if (!session || isUnauthorized(schemas.error)) return <SignInRequired />;
  if (schemas.error) return <PanelError title="Database unavailable" error={schemas.error} />;

  const visibleTables = (tables.data?.tables ?? []).filter((entry) =>
    entry.name.toLowerCase().includes(tableFilter.toLowerCase()),
  );

  return (
    <div className="flex h-full bg-background">
      <aside className="flex w-56 shrink-0 flex-col border-r border-border">
        <div className="grid gap-2 p-2 pb-1">
          <div className="flex items-center gap-1">
            <Select
              value={connectionId ? String(connectionId) : 'builtin'}
              onValueChange={(value) =>
                value && switchConnection(value === 'builtin' ? null : Number(value))
              }
            >
              <SelectTrigger className="h-8 min-w-0 flex-1" title="Database connection">
                <SelectValue placeholder="Dockflow (built-in)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="builtin">Dockflow (built-in)</SelectItem>
                {savedConnections.map((entry) => (
                  <SelectItem key={entry.id} value={String(entry.id)}>
                    {entry.name} · {entry.engine}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Badge variant="secondary" className="shrink-0">
              {engine}
            </Badge>
            <Button
              size="icon"
              variant="ghost"
              className="size-8 shrink-0"
              title="Add connection"
              onClick={() => setConnectionDialog({ mode: 'create' })}
            >
              <Plus className="size-4" />
            </Button>
            {activeConnection ? (
              <Button
                size="icon"
                variant="ghost"
                className="size-8 shrink-0"
                title="Edit connection"
                onClick={() => setConnectionDialog({ mode: 'edit', connection: activeConnection })}
              >
                <Pencil className="size-4" />
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Database className="size-4 text-muted-foreground" />
            <Select
              value={schema}
              onValueChange={(value) => {
                if (value) {
                  setSchema(value);
                  setTable(null);
                }
              }}
            >
              <SelectTrigger className="h-8 flex-1">
                <SelectValue placeholder={schema} />
              </SelectTrigger>
              <SelectContent>
                {(schemas.data?.schemas ?? [schema]).map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              title="Refresh"
              onClick={() => void invalidate()}
            >
              <RefreshCw className="size-4" />
            </Button>
          </div>
          <div className="relative">
            <Search className="absolute top-2 left-2 size-4 text-muted-foreground" />
            <Input
              value={tableFilter}
              onChange={(event) => setTableFilter(event.target.value)}
              placeholder="Filter tables…"
              className="h-8 pl-8"
            />
          </div>
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" /> New table
          </Button>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          <div className="grid gap-0.5 p-1">
            {tables.isPending ? <Skeleton className="h-24" /> : null}
            {visibleTables.map((entry) => (
              <ContextMenu key={entry.name}>
                <ContextMenuTrigger
                  render={
                    <button
                      type="button"
                      onClick={() => setTable(entry.name)}
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent ${
                        table === entry.name ? 'bg-accent font-medium' : ''
                      }`}
                    />
                  }
                >
                  <Table2 className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                  {entry.type === 'view' ? <Badge variant="secondary">view</Badge> : null}
                  <span className="text-xs text-muted-foreground">
                    {entry.rowEstimate >= 0 ? entry.rowEstimate.toLocaleString() : ''}
                  </span>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem onClick={() => setTable(entry.name)}>Open</ContextMenuItem>
                  <ContextMenuItem
                    onClick={() => {
                      setRenameTarget(entry.name);
                      setRenameValue(entry.name);
                    }}
                  >
                    Rename…
                  </ContextMenuItem>
                  <ContextMenuItem
                    onClick={() =>
                      setConfirm({
                        title: `Truncate ${entry.name}?`,
                        description: 'All rows will be deleted. This cannot be undone.',
                        actionLabel: 'Truncate',
                        run: () =>
                          truncateTable.mutate({ connectionId, schema, table: entry.name }),
                      })
                    }
                  >
                    Truncate…
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    onClick={() =>
                      setConfirm({
                        title: `Drop ${entry.name}?`,
                        description:
                          'The table and all its data will be permanently deleted. This cannot be undone.',
                        actionLabel: 'Drop table',
                        run: () => dropTable.mutate({ connectionId, schema, table: entry.name }),
                      })
                    }
                  >
                    Drop…
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            ))}
            {!tables.isPending && visibleTables.length === 0 ? (
              <p className="p-2 text-sm text-muted-foreground">No tables.</p>
            ) : null}
          </div>
        </ScrollArea>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <Tabs defaultValue="rows" className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-2 px-2 pt-2">
            <TabsList className="ml-auto">
              <TabsTrigger value="rows">Rows</TabsTrigger>
              <TabsTrigger value="structure">Structure</TabsTrigger>
              <TabsTrigger value="sql">SQL</TabsTrigger>
            </TabsList>
          </div>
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
                description="Pick a table on the left, or run SQL in the SQL tab."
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
                description="Pick a table on the left."
              />
            )}
          </TabsContent>
          <TabsContent value="sql" className="min-h-0 flex-1">
            <SqlTab connectionId={connectionId} engine={engine} />
          </TabsContent>
        </Tabs>
      </main>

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

      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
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
  const [rowForm, setRowForm] = useState<{ mode: 'insert' } | { mode: 'edit'; row: Row } | null>(
    null,
  );
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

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
            <button
              type="button"
              className="flex items-center gap-1 font-medium hover:text-foreground"
              title={`${column.type}${column.primaryKey ? ' · primary key' : ''}`}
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
              <button
                type="button"
                className={`block max-w-72 truncate text-left font-mono text-xs ${
                  value === null ? 'text-muted-foreground italic' : ''
                }`}
                title={formatValue(value)}
                onDoubleClick={() => {
                  if (hasPk) {
                    setEditing({ row: row.original, column: column.name, draft: draftOf(value) });
                  }
                }}
              >
                {formatValue(value)}
              </button>
            );
          },
        }),
      ),
      {
        id: '__actions',
        header: '',
        cell: ({ row }) => (
          <span className="flex justify-end gap-1">
            <Button
              size="icon"
              variant="ghost"
              className="size-7"
              title={hasPk ? 'Edit row' : 'No primary key — edit via SQL'}
              disabled={!hasPk}
              onClick={() => setRowForm({ mode: 'edit', row: row.original })}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-7"
              title={hasPk ? 'Delete row' : 'No primary key — delete via SQL'}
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
          </span>
        ),
      },
    ],
    [columnsMeta, editing, orderBy, orderDir, rows],
  );

  const grid = useLegacyTable({ data: rows, columns, getCoreRowModel: getCoreRowModel() });

  if (meta.error) return <PanelError title="Could not load table" error={meta.error} />;
  if (rowsQuery.error) return <PanelError title="Could not load rows" error={rowsQuery.error} />;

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
        <Button size="sm" onClick={() => setRowForm({ mode: 'insert' })}>
          <Plus className="size-4" /> Insert row
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-8"
          title="Refresh"
          onClick={() => void invalidate()}
        >
          <RefreshCw className="size-4" />
        </Button>
        {!hasPk && columnsMeta.length > 0 ? (
          <span className="text-xs text-muted-foreground">
            No primary key: inline edit/delete disabled, use SQL.
          </span>
        ) : null}
        <span className="ml-auto text-xs text-muted-foreground">{total.toLocaleString()} rows</span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {meta.isPending || rowsQuery.isPending ? (
          <Skeleton className="m-4 h-40" />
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
                  <TableCell colSpan={columns.length} className="text-center text-muted-foreground">
                    No rows.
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
      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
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
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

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

  if (meta.error) return <PanelError title="Could not load structure" error={meta.error} />;
  if (meta.isPending) return <Skeleton className="m-4 h-40" />;

  return (
    <div className="h-full overflow-auto p-3">
      <div className="mb-2 flex items-center">
        <h3 className="text-sm font-medium">Columns</h3>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => setAddOpen(true)}>
          <Plus className="size-4" /> Add column
        </Button>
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
              <TableCell
                className="max-w-56 truncate font-mono text-xs"
                title={column.default ?? ''}
              >
                {column.default ?? '—'}
              </TableCell>
              <TableCell>
                <span className="flex gap-1">
                  {column.primaryKey ? (
                    <Badge variant="secondary">
                      <KeyRound className="size-3" /> PK
                    </Badge>
                  ) : null}
                  {column.foreignKey ? (
                    <Badge variant="outline" title={column.foreignKey}>
                      <Link2 className="size-3" /> {column.foreignKey}
                    </Badge>
                  ) : null}
                </span>
              </TableCell>
              <TableCell>
                <span className="flex justify-end gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    title="Rename column"
                    onClick={() => {
                      setRenameTarget(column.name);
                      setRenameValue(column.name);
                    }}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    title="Drop column"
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

      <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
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

  const columns = useMemo<LegacyColumnDef<Row>[]>(
    () =>
      (result?.columns ?? []).map((name) => ({
        id: name,
        accessorKey: name,
        header: name,
        cell: ({ row }) => (
          <span
            className={`block max-w-96 truncate font-mono text-xs ${
              row.original[name] === null ? 'text-muted-foreground italic' : ''
            }`}
            title={formatValue(row.original[name])}
          >
            {formatValue(row.original[name])}
          </span>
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
      <div className="flex flex-wrap items-center gap-3 p-2 pb-1">
        <Button size="sm" onClick={run} disabled={runQuery.isPending || !sql.trim()}>
          <Play className="size-4" /> {runQuery.isPending ? 'Running…' : 'Run'}
        </Button>
        <span className="text-xs text-muted-foreground">Cmd/Ctrl+Enter</span>
        <span
          className={`ml-auto flex items-center gap-2 rounded-md px-2 py-1 text-sm ${
            readOnly ? '' : 'bg-destructive/10 text-destructive'
          }`}
        >
          {readOnly ? null : <TriangleAlert className="size-4" />}
          Read-only
          <Switch checked={readOnly} onCheckedChange={(checked) => setReadOnly(checked)} />
        </span>
        {!readOnly ? (
          <span className="text-xs text-destructive">Writes enabled — SQL runs as-is.</span>
        ) : null}
      </div>
      <div className="h-48 shrink-0 border-b border-border">
        <Editor
          language="sql"
          theme="vs-dark"
          value={sql}
          onChange={(value) => setSql(value ?? '')}
          onMount={(editor, monaco) => {
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, run);
          }}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            scrollBeyondLastLine: false,
            automaticLayout: true,
          }}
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
