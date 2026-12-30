import type { Engine, NewColumn } from '@dockflow/plugin-database/functions/database-types';
import { mutationToast } from '@dockflow/plugin-database/functions/mutation-toast';
import { validateCreateTableDraft } from '@dockflow/plugin-database/functions/validate-create-table-draft';
import { useMutation } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from '@/components/AnimatedIcon';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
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
import { toast } from '@/components/ui/toast';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { suggestTableName } from '@/lib/smart-defaults/suggest-table-name';
import { useTRPC } from '@/lib/trpc';
import { ColumnFields } from './column-fields';
import { useInvalidateDb } from './use-invalidate-db';

/** A draft column row; draftId is its stable React identity while editing. */
type DraftColumn = NewColumn & { draftId: string };

export function CreateTableDialog({
  open,
  onOpenChange,
  connectionId,
  engine,
  schema,
  existingTables,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connectionId: number | null;
  engine: Engine;
  schema: string;
  existingTables?: string[] | undefined;
  onCreated: (name: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateDb();
  const [name, setName] = useState('');
  const [columns, setColumns] = useState<DraftColumn[]>(() => [
    {
      draftId: crypto.randomUUID(),
      name: 'id',
      type: engine === 'sqlite' ? 'serial' : 'bigserial',
      nullable: false,
      primaryKey: true,
      default: '',
    },
    {
      draftId: crypto.randomUUID(),
      name: '',
      type: 'text',
      nullable: true,
      primaryKey: false,
      default: '',
    },
  ]);

  const [submitted, setSubmitted] = useState(false);
  // Smart default (UX phase 33): each open starts from a fresh
  // suggestion uniquified against the schema, not the last name used.
  // Seeded on the closed→open transition during render, so later
  // table-list refreshes never overwrite what the user typed.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(suggestTableName(existingTables));
      setSubmitted(false);
    }
  }
  const validationMessages = {
    required: t('formFieldRequired'),
    tableNameLabel: 'Table name',
    columnLabel: (index: number) => `Column ${index + 1} name`,
  };
  const formErrors = submitted
    ? validateCreateTableDraft(
        { name, columnNames: columns.map((column) => column.name) },
        validationMessages,
      )
    : [];
  const errorFor = (fieldId: string) =>
    formErrors.find((error) => error.fieldId === fieldId)?.message;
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
        <FormErrorSummary errors={formErrors} />
        <div className="grid gap-1">
          <Label htmlFor="create-table-name">
            Table name
            <RequiredMark />
          </Label>
          <Input
            id="create-table-name"
            aria-required
            aria-invalid={errorFor('create-table-name') ? true : undefined}
            aria-describedby={errorFor('create-table-name') ? 'create-table-name-error' : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onFocus={(event) => event.target.select()}
            className="font-mono text-xs"
            placeholder="my_table"
          />
          <p className="text-xs text-muted-foreground">{t('smartDefaultHint')}</p>
          {errorFor('create-table-name') ? (
            <p id="create-table-name-error" className="text-xs text-destructive">
              {errorFor('create-table-name')}
            </p>
          ) : null}
        </div>
        <div className="grid gap-4">
          {columns.map((column, index) => (
            <div key={column.draftId} className="rounded-md border border-border p-3">
              <div className="mb-2 flex items-center">
                <span className="text-xs font-medium text-muted-foreground">
                  Column {index + 1}
                </span>
                <Button
                  size="icon"
                  aria-label="Remove column"
                  variant="ghost"
                  className="ms-auto size-7"
                  disabled={columns.length === 1}
                  onClick={() => setColumns(columns.filter((_, i) => i !== index))}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <ColumnFields
                nameId={`create-table-column-${index}`}
                nameError={errorFor(`create-table-column-${index}`)}
                engine={engine}
                value={column}
                onChange={(next) =>
                  setColumns(
                    columns.map((entry, i) =>
                      i === index ? { ...next, draftId: entry.draftId } : entry,
                    ),
                  )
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
                {
                  draftId: crypto.randomUUID(),
                  name: '',
                  type: 'text',
                  nullable: true,
                  primaryKey: false,
                  default: '',
                },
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
            disabled={createTable.isPending}
            onClick={() => {
              setSubmitted(true);
              const errors = validateCreateTableDraft(
                { name, columnNames: columns.map((column) => column.name) },
                validationMessages,
              );
              const first = firstFormErrorFieldId(errors);
              if (first) {
                focusFormField(first);
                return;
              }
              createTable.mutate({
                connectionId,
                schema,
                name: name.trim(),
                columns: columns.map((column) => ({
                  name: column.name.trim(),
                  type: column.type,
                  nullable: column.nullable,
                  primaryKey: column.primaryKey,
                  default: column.default,
                })),
              });
            }}
          >
            Create table
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
