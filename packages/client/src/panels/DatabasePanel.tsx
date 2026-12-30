import { formatCount } from '@dockflow/lib/number-format/format-count';
import type {
  ConfirmState,
  Engine,
  SavedConnection,
} from '@dockflow/plugin-database/functions/database-types';
import { mutationToast } from '@dockflow/plugin-database/functions/mutation-toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eraser, Link2, Table2, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Database,
  Database as DatabaseAnimated,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  SquarePen,
} from '@/components/AnimatedIcon';
import { ConfirmDialog } from '@/components/database/confirm-dialog';
import { ConnectionDialog } from '@/components/database/connection-dialog';
import { CreateTableDialog } from '@/components/database/create-table-dialog';
import { DataDiffTab } from '@/components/database/data-diff-tab';
import { DatabaseSidebar } from '@/components/database/database-sidebar';
import { ErDiagramTab } from '@/components/database/er-diagram-tab';
import { RoleHealthStrip } from '@/components/database/role-health-strip';
import { RowsTab } from '@/components/database/rows-tab';
import { SqlTab } from '@/components/database/sql-tab';
import { StructureTab } from '@/components/database/structure-tab';
import { useInvalidateDb } from '@/components/database/use-invalidate-db';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { isUnauthorized } from '@/components/is-unauthorized';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { TeachEmptyState } from '@/components/panel-states/TeachEmptyState';
import { RequiredMark } from '@/components/required-mark';
import { SignInRequired } from '@/components/sign-in-required';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@/lib/clipboard';
import { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { createIntentPrefetch } from '@/lib/perf/create-intent-prefetch';
import { useTRPC } from '@/lib/trpc';
import { useContextActions } from '@/lib/use-context-actions';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useSetting } from '@/lib/use-setting';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useAppStore } from '@/store/app-store';
import { fetchAllKeysetItems } from '../lib/fetch-all-keyset-items';

import { useTRPCClient } from '@/lib/trpc';
export function DatabasePanel() {
  const { t } = useTranslation();
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const invalidate = useInvalidateDb();
  // §10 intent prefetch: dwelling on a table row warms its schema
  // and first rows page (the rows tab's defaults) before the click.
  const intentPrefetch = useRef(createIntentPrefetch()).current;

  const [connectionId, setConnectionId] = useState<number | null>(() => {
    const stored = readScopedMirror('dockflow-db-connection');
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
  const [renameSubmitted, setRenameSubmitted] = useState(false);
  const renameErrors = renameSubmitted
    ? collectFormErrors([
        {
          fieldId: 'database-rename-table',
          label: 'Table name',
          message: renameValue.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const [tab, setTab] = useState('rows');
  const [tableSearch, setTableSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(
    () => readScopedMirror('dockflow-db-sidebar') !== 'closed',
  );
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const stored = Number(readScopedMirror('dockflow-db-sidebar-width'));
    return stored >= 160 && stored <= 420 ? stored : 220;
  });
  const [showRoleHealth, setShowRoleHealth] = useState(
    () => readScopedMirror('dockflow-db-role-health') !== 'hidden',
  );
  const toggleRoleHealth = () =>
    setShowRoleHealth((open) => {
      writeScopedMirror('dockflow-db-role-health', open ? 'hidden' : 'shown');
      return !open;
    });
  const toggleDbSidebar = () =>
    setSidebarOpen((open) => {
      writeScopedMirror('dockflow-db-sidebar', open ? 'closed' : 'open');
      return !open;
    });

  // Keyset list (§22): walk every page, same query key.
  const connections = useQuery({
    queryKey: trpc.db.connections.list.queryKey(),
    queryFn: () =>
      fetchAllKeysetItems((cursor) => client.db.connections.list.query({ limit: 500, cursor })),
    enabled: Boolean(session),
  });
  const savedConnections = (connections.data ?? []) as SavedConnection[];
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
    fireAndForget('invalidate database queries', invalidate());
  }, [showInternalTables, invalidate]);

  const prefetchTable = (name: string) => {
    intentPrefetch.schedule(`table:${connectionId}:${schema}:${name}`, async () => {
      await Promise.all([
        queryClient.prefetchQuery(
          trpc.db.table.queryOptions({ connectionId, schema, table: name }),
        ),
        queryClient.prefetchQuery(
          trpc.db.rows.queryOptions({
            connectionId,
            schema,
            table: name,
            limit: 50,
            offset: 0,
            orderBy: undefined,
            orderDir: 'asc',
            filter: undefined,
          }),
        ),
      ]);
    });
  };

  const switchConnection = (id: number | null) => {
    setConnectionId(id);
    if (id) writeScopedMirror('dockflow-db-connection', String(id));
    else removeScopedMirror('dockflow-db-connection');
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
        setRenameSubmitted(false);
        setRenameTarget(null);
        toast.add({ title: 'Table renamed' });
        await invalidate();
        return data;
      },
    }),
  );

  const submitRenameTable = () => {
    setRenameSubmitted(true);
    if (!renameValue.trim()) {
      focusFormField('database-rename-table');
      return;
    }
    if (renameTarget) {
      renameTable.mutate({
        connectionId,
        schema,
        table: renameTarget,
        newName: renameValue.trim(),
      });
    }
  };

  // Mirror the selection for the location breadcrumbs (UX §2): the
  // command centre trail reads workspace › Database › schema.table.
  const setActiveDatabaseTable = useAppStore((state) => state.setActiveDatabaseTable);
  useEffect(() => {
    setActiveDatabaseTable(table ? { schema, table } : null);
    return () => setActiveDatabaseTable(null);
  }, [schema, table, setActiveDatabaseTable]);

  const tableEntries = tables.data?.tables ?? [];
  const dbTableRequest = useAppStore((state) => state.dbTableRequest);
  // React to each new request nonce only; the request payload and the
  // inline switchConnection are read latest via ref.
  const dbTableNonce = dbTableRequest?.nonce;
  const dbTableRequestRef = useRef({ dbTableRequest, switchConnection });
  dbTableRequestRef.current = { dbTableRequest, switchConnection };
  useEffect(() => {
    void dbTableNonce;
    const { dbTableRequest: request, switchConnection: switchLatest } = dbTableRequestRef.current;
    if (!request) return;
    switchLatest(null);
    setSchema(request.schema);
    setTable(request.table);
    setTab('rows');
  }, [dbTableNonce]);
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
            entry.rowEstimate >= 0
              ? ` · ~${formatCount(entry.rowEstimate, i18n.language)} rows`
              : ''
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
          setRenameSubmitted(false);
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
            actionLabel: 'Truncate table',
            cancelLabel: 'Keep rows',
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
            cancelLabel: 'Keep table',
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
            {
              id: 'db.view.er',
              label: i18n.t('panelUx.erDiagram'),
              checked: tab === 'er',
              onSelect: () => setTab('er'),
            },
            {
              id: 'db.view.diff',
              label: i18n.t('panelUx.dataDiff'),
              checked: tab === 'diff',
              disabled: !table,
              disabledReason: 'Select a table first',
              onSelect: () => setTab('diff'),
            },
            {
              id: 'db.view.role-health',
              label: t('databasePanel.roleHealthToggle'),
              checked: showRoleHealth,
              separatorBefore: true,
              onSelect: toggleRoleHealth,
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
                      entry.rowEstimate >= 0
                        ? ` · ~${formatCount(entry.rowEstimate, i18n.language)} rows`
                        : ''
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
                          setRenameSubmitted(false);
                        },
                      },
                      {
                        id: `db.table.${entry.name}.truncate`,
                        label: 'Truncate…',
                        onSelect: () =>
                          setConfirm({
                            title: `Truncate ${entry.name}?`,
                            description: 'All rows will be deleted. This cannot be undone.',
                            actionLabel: 'Truncate table',
                            cancelLabel: 'Keep rows',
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
                            cancelLabel: 'Keep table',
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
        <DatabaseSidebar
          width={sidebarWidth}
          onWidthChange={(next) => {
            setSidebarWidth(next);
            writeScopedMirror('dockflow-db-sidebar-width', String(next));
          }}
          connectionId={connectionId}
          savedConnections={savedConnections}
          activeConnection={activeConnection}
          onSwitchConnection={switchConnection}
          onAddConnection={() => setConnectionDialog({ mode: 'create' })}
          onEditConnection={() =>
            activeConnection && setConnectionDialog({ mode: 'edit', connection: activeConnection })
          }
          onHide={toggleDbSidebar}
          schema={schema}
          schemas={schemas.data?.schemas ?? [schema]}
          onSchemaChange={(value) => {
            setSchema(value);
            setTable(null);
          }}
          tableSearch={tableSearch}
          onTableSearchChange={setTableSearch}
          onRefresh={() => void invalidate()}
          onCreateTable={() => setCreateOpen(true)}
          tablesPending={tables.isPending}
          tablesError={tables.isError ? tables.error : null}
          onRetryTables={() => void tables.refetch()}
          entries={tableEntries}
          selectedTable={table}
          onSelectTable={setTable}
          onPrefetchTable={prefetchTable}
          onCancelPrefetchTable={(name) =>
            intentPrefetch.cancel(`table:${connectionId}:${schema}:${name}`)
          }
          hiddenInternal={tables.data?.hiddenInternal ?? 0}
        />
      ) : (
        <div className="flex shrink-0 flex-col bg-(--shell-background) p-1">
          <Tip content="Show tables sidebar">
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={toggleDbSidebar}
              aria-label="Show tables sidebar"
            >
              <PanelLeftOpen />
            </Button>
          </Tip>
        </div>
      )}
      <section className="flex min-w-0 flex-1 flex-col">
        {connectionId === null && showRoleHealth ? <RoleHealthStrip /> : null}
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
              <TeachEmptyState
                icon={<Database className="size-6" />}
                title={t('panelStates.noTableTitle')}
                purpose={t('panelStates.noTablePurpose')}
                primary={{
                  label: t('panelStates.openSqlTab'),
                  onAction: () => setTab('sql'),
                }}
                secondary={{
                  label: t('panelStates.showTables'),
                  onAction: toggleDbSidebar,
                }}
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
              <TeachEmptyState
                icon={<Database className="size-6" />}
                title={t('panelStates.noTableTitle')}
                purpose={t('panelStates.noTablePurpose')}
                primary={{
                  label: t('panelStates.showTables'),
                  onAction: toggleDbSidebar,
                }}
                secondary={{
                  label: t('panelStates.openSqlTab'),
                  onAction: () => setTab('sql'),
                }}
              />
            )}
          </TabsContent>
          <TabsContent value="sql" className="min-h-0 flex-1">
            <SqlTab connectionId={connectionId} engine={engine} />
          </TabsContent>
          <TabsContent value="er" className="min-h-0 flex-1">
            <ErDiagramTab
              key={`${connectionId}.${schema}`}
              connectionId={connectionId}
              schema={schema}
              onSelectTable={(name) => {
                setTable(name);
                setTab('rows');
              }}
            />
          </TabsContent>
          <TabsContent value="diff" className="min-h-0 flex-1">
            {table ? (
              <DataDiffTab
                key={`${connectionId}.${schema}.${table}`}
                connectionId={connectionId}
                schema={schema}
                table={table}
                savedConnections={savedConnections}
              />
            ) : null}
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
        existingTables={tableEntries.map((entry) => entry.name)}
        onCreated={(name) => setTable(name)}
      />

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRenameTarget(null);
            setRenameSubmitted(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename table</DialogTitle>
            <DialogDescription>
              Rename {renameTarget} in schema {schema}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <FormErrorSummary errors={renameErrors} />
            <label htmlFor="database-rename-table" className="text-sm font-medium">
              Table name
              <RequiredMark />
            </label>
            <Input
              id="database-rename-table"
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              aria-required
              aria-invalid={renameErrors.length > 0 || undefined}
              aria-describedby={renameErrors.length > 0 ? 'database-rename-table-error' : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitRenameTable();
              }}
            />
            {renameErrors[0] ? (
              <p id="database-rename-table-error" className="text-xs text-destructive">
                {renameErrors[0].message}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button disabled={renameTable.isPending} onClick={submitRenameTable}>
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog confirm={confirm} onClose={() => setConfirmState(null)} />
    </div>
  );
}
