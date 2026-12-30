import type {
  ConfirmState,
  Engine,
  NewColumn,
} from '@dockflow/plugin-database/functions/database-types';
import { mutationToast } from '@dockflow/plugin-database/functions/mutation-toast';
import { useMutation, useQuery } from '@tanstack/react-query';
import { KeyRound, Link2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, SquarePen } from '@/components/AnimatedIcon';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { PanelLoading } from '@/components/panel-loading';
import { RequiredMark } from '@/components/required-mark';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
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
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { confirmDestructiveEnabled } from '@/lib/confirm-destructive-enabled';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { useTRPC } from '@/lib/trpc';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { ColumnFields } from './column-fields';
import { ConfirmDialog } from './confirm-dialog';
import { useInvalidateDb } from './use-invalidate-db';

export function StructureTab({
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
  const { t } = useTranslation();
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
  const [addSubmitted, setAddSubmitted] = useState(false);
  const [renameSubmitted, setRenameSubmitted] = useState(false);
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
        setAddSubmitted(false);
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
        setRenameSubmitted(false);
        toast.add({ title: 'Column renamed' });
        await invalidate();
      },
    }),
  );

  const addErrors = addSubmitted
    ? collectFormErrors([
        {
          fieldId: 'database-add-column-name',
          label: 'Name',
          message: newColumn.name.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const renameErrors = renameSubmitted
    ? collectFormErrors([
        {
          fieldId: 'database-rename-column-name',
          label: 'Column name',
          message: renameValue.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];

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
                      aria-label="Rename column"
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
                  <Tip
                    content="Drop column"
                    consequence="The column and its data are permanently deleted."
                  >
                    <Button
                      size="icon"
                      aria-label="Drop column"
                      variant="ghost"
                      className="size-7"
                      onClick={() =>
                        setConfirm({
                          title: `Drop column ${column.name}?`,
                          description: 'The column and its data will be permanently deleted.',
                          actionLabel: 'Drop column',
                          cancelLabel: 'Keep column',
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

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) setAddSubmitted(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add column</DialogTitle>
            <DialogDescription>
              To {schema}.{table}
            </DialogDescription>
          </DialogHeader>
          <FormErrorSummary errors={addErrors} />
          <ColumnFields
            engine={engine}
            value={newColumn}
            onChange={setNewColumn}
            nameId="database-add-column-name"
            nameError={addErrors[0]?.message}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={addColumn.isPending}
              onClick={() => {
                setAddSubmitted(true);
                if (!newColumn.name.trim()) {
                  focusFormField('database-add-column-name');
                  return;
                }
                addColumn.mutate({
                  connectionId,
                  schema,
                  table,
                  column: { ...newColumn, name: newColumn.name.trim() },
                });
              }}
            >
              Add column
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            <DialogTitle>Rename column</DialogTitle>
            <DialogDescription>Rename {renameTarget}.</DialogDescription>
          </DialogHeader>
          <FormErrorSummary errors={renameErrors} />
          <div className="grid gap-1">
            <Label htmlFor="database-rename-column-name">
              Column name
              <RequiredMark />
            </Label>
            <Input
              id="database-rename-column-name"
              value={renameValue}
              aria-required
              aria-invalid={renameErrors.length > 0 || undefined}
              aria-describedby={
                renameErrors.length > 0 ? 'database-rename-column-name-error' : undefined
              }
              onChange={(event) => setRenameValue(event.target.value)}
            />
            {renameErrors[0] ? (
              <p id="database-rename-column-name-error" className="text-xs text-destructive">
                {renameErrors[0].message}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={renameColumn.isPending}
              onClick={() => {
                setRenameSubmitted(true);
                if (!renameValue.trim()) {
                  focusFormField('database-rename-column-name');
                  return;
                }
                if (renameTarget)
                  renameColumn.mutate({
                    connectionId,
                    schema,
                    table,
                    column: renameTarget,
                    newName: renameValue.trim(),
                  });
              }}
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
