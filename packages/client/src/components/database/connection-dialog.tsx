import type { Engine, SavedConnection } from '@dockflow/plugin-database/functions/database-types';
import { validateConnectionDraft } from '@dockflow/plugin-database/functions/validate-connection-draft';
import { useMutation } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { useTRPC } from '@/lib/trpc';
import { useInvalidateDb } from './use-invalidate-db';

export function ConnectionDialog({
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
  const { t } = useTranslation();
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
  const [submitted, setSubmitted] = useState(false);
  const validationMessages = {
    required: t('formFieldRequired'),
    portRange: t('formPortRange'),
    labels: {
      name: 'Name',
      file: 'File (inside data/)',
      host: 'Host',
      port: 'Port',
      database: 'Database',
      username: 'Username',
    },
  };
  const formErrors = submitted
    ? validateConnectionDraft(
        { name, engine, host, port, database, username, filePath },
        validationMessages,
      )
    : [];
  const errorFor = (fieldId: string) =>
    formErrors.find((error) => error.fieldId === fieldId)?.message;
  const validateOrFocus = () => {
    setSubmitted(true);
    const errors = validateConnectionDraft(
      { name, engine, host, port, database, username, filePath },
      validationMessages,
    );
    const first = firstFormErrorFieldId(errors);
    if (first) focusFormField(first);
    return errors.length === 0;
  };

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
          <FormErrorSummary errors={formErrors} />
          <div className="grid gap-1">
            <Label htmlFor="connection-name">
              Name
              <RequiredMark />
            </Label>
            <Input
              id="connection-name"
              aria-required
              aria-invalid={errorFor('connection-name') ? true : undefined}
              aria-describedby={errorFor('connection-name') ? 'connection-name-error' : undefined}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Production"
            />
            {errorFor('connection-name') ? (
              <p id="connection-name-error" className="text-xs text-destructive">
                {errorFor('connection-name')}
              </p>
            ) : null}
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
              <Label htmlFor="connection-file">
                File (inside data/)
                <RequiredMark />
              </Label>
              <Input
                id="connection-file"
                aria-required
                aria-invalid={errorFor('connection-file') ? true : undefined}
                aria-describedby={errorFor('connection-file') ? 'connection-file-error' : undefined}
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
                  <Label htmlFor="connection-host">
                    Host
                    <RequiredMark />
                  </Label>
                  <Input
                    id="connection-host"
                    aria-required
                    aria-invalid={errorFor('connection-host') ? true : undefined}
                    aria-describedby={
                      errorFor('connection-host') ? 'connection-host-error' : undefined
                    }
                    value={host}
                    onChange={(event) => setHost(event.target.value)}
                  />
                  {errorFor('connection-file') ? (
                    <p id="connection-file-error" className="text-xs text-destructive">
                      {errorFor('connection-file')}
                    </p>
                  ) : null}
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="connection-port">
                    Port
                    <RequiredMark />
                  </Label>
                  <NumericInput
                    id="connection-port"
                    aria-required
                    aria-invalid={errorFor('connection-port') ? true : undefined}
                    aria-describedby={
                      errorFor('connection-port') ? 'connection-port-error' : undefined
                    }
                    min={1}
                    max={65535}
                    value={Number(port) || (engine === 'mysql' ? 3306 : 5432)}
                    onChange={(next) => setPort(String(next))}
                  />
                  {errorFor('connection-host') ? (
                    <p id="connection-host-error" className="text-xs text-destructive">
                      {errorFor('connection-host')}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="connection-database">
                  Database
                  <RequiredMark />
                </Label>
                <Input
                  id="connection-database"
                  aria-required
                  aria-invalid={errorFor('connection-database') ? true : undefined}
                  aria-describedby={
                    errorFor('connection-database') ? 'connection-database-error' : undefined
                  }
                  value={database}
                  onChange={(event) => setDatabase(event.target.value)}
                />
                {errorFor('connection-port') ? (
                  <p id="connection-port-error" className="text-xs text-destructive">
                    {errorFor('connection-port')}
                  </p>
                ) : null}
              </div>
              <div className="grid gap-1">
                <Label htmlFor="connection-username">
                  Username
                  <RequiredMark />
                </Label>
                <Input
                  id="connection-username"
                  aria-required
                  aria-invalid={errorFor('connection-username') ? true : undefined}
                  aria-describedby={
                    errorFor('connection-username') ? 'connection-username-error' : undefined
                  }
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="off"
                />
                {errorFor('connection-database') ? (
                  <p id="connection-database-error" className="text-xs text-destructive">
                    {errorFor('connection-database')}
                  </p>
                ) : null}
              </div>
              <div className="grid gap-1">
                <Label>
                  Password{initial?.hasPassword ? ' (leave blank to keep current)' : ''}
                </Label>
                <Input
                  aria-label="Password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                />
                {errorFor('connection-username') ? (
                  <p id="connection-username-error" className="text-xs text-destructive">
                    {errorFor('connection-username')}
                  </p>
                ) : null}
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
              if (!validateOrFocus()) return;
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
            disabled={busy}
            onClick={() => {
              if (!validateOrFocus()) return;
              if (initial) update.mutate({ ...draft, id: initial.id });
              else create.mutate(draft);
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
