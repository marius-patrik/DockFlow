import { useMutation } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import { useTRPC } from '@/lib/trpc';
import type { Engine, SavedConnection } from './database-types';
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
