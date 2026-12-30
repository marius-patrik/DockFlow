import type { ColumnMeta, Row } from '@dockflow/plugin-database/functions/database-types';
import { draftOf } from '@dockflow/plugin-database/functions/draft-of';
import { mutationToast } from '@dockflow/plugin-database/functions/mutation-toast';
import { parseValue } from '@dockflow/plugin-database/functions/parse-value';
import { inverseRowValues } from '@dockflow/plugin-database/functions/row-undo';
import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { FormRecoveredNotice } from '@/components/form-recovered-notice';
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
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useFormRecovery } from '@/components/use-form-recovery';
import i18n from '@/i18n';
import { useTRPC } from '@/lib/trpc';
import { useInvalidateDb } from './use-invalidate-db';

export function RowFormDialog({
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

  // Row-form recovery (§12): typed cell values survive reload/crash
  // with a notice; secret-named columns never persist (store drops
  // them); a successful save clears the recovery copy.
  const recovery = useFormRecovery(
    `db-row:${connectionId ?? 'local'}:${schema}.${table}:${initial ? 'edit' : 'insert'}`,
    drafts,
    (recovered) => setDrafts((current) => ({ ...current, ...recovered })),
  );

  const insertRow = useMutation(
    trpc.db.insertRow.mutationOptions({
      ...mutationToast('Row inserted', invalidate),
      onSuccess: async () => {
        recovery.clear();
        onClose();
        toast.add({ title: 'Row inserted' });
        await invalidate();
      },
    }),
  );
  const revertRow = useMutation(
    trpc.db.updateRow.mutationOptions(mutationToast('Row restored', invalidate)),
  );
  const updateRow = useMutation(
    trpc.db.updateRow.mutationOptions({
      onError: (error) => toast.add({ title: 'Row updated failed', description: error.message }),
    }),
  );

  const submit = () => {
    const values: Row = {};
    for (const column of columns) {
      if (!initial && omit[column.name]) continue;
      values[column.name] = parseValue(
        column,
        drafts[column.name] ?? '',
        nulls[column.name] ?? false,
      );
    }
    if (initial) {
      const pk = Object.fromEntries(
        columns.filter((c) => c.primaryKey).map((c) => [c.name, initial[c.name]]),
      );
      const before = initial;
      updateRow.mutate(
        { connectionId, schema, table, pk, values },
        {
          onSuccess: async () => {
            recovery.clear();
            onClose();
            toast.add({
              type: 'success',
              title: 'Row updated',
              actionProps: {
                children: i18n.t('dataLoss.undo'),
                onClick: () =>
                  revertRow.mutate({
                    connectionId,
                    schema,
                    table,
                    pk,
                    values: inverseRowValues(before, values),
                  }),
              },
            });
            await invalidate();
          },
        },
      );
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
        <FormRecoveredNotice
          restored={recovery.restored}
          onDiscard={() => {
            recovery.clear();
            setDrafts(
              Object.fromEntries(
                columns.map((column) => [column.name, draftOf(initial?.[column.name])]),
              ),
            );
          }}
        />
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
                    aria-label={column.name}
                    value={drafts[column.name] ?? ''}
                    onChange={(event) =>
                      setDrafts({ ...drafts, [column.name]: event.target.value })
                    }
                    className="flex-1 font-mono text-xs"
                    rows={3}
                  />
                ) : (
                  <Input
                    aria-label={column.name}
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
