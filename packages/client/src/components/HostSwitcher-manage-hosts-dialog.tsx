import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Server } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { NumericInput } from '@/components/numeric-input';
import { RequiredMark } from '@/components/required-mark';
import { SshIdentitySettings } from '@/components/ssh-identity-settings';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import type { HostInfo } from '@/lib/host-types';
import { useTRPC } from '@/lib/trpc';
import { validateHostDraft } from '@/lib/validate-host-draft';

export function ManageHostsDialog({
  open,
  onOpenChange,
  hosts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hosts: HostInfo[];
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: '',
    hostname: '',
    username: '',
    port: '22',
    defaultPath: '',
  });
  const invalidate = () => {
    fireAndForget(
      'invalidate hosts queries',
      queryClient.invalidateQueries(trpc.hosts.pathFilter()),
    );
  };
  const [submitted, setSubmitted] = useState(false);
  const validationMessages = {
    required: t('formFieldRequired'),
    portRange: t('formPortRange'),
    labels: { name: t('hosts.name'), hostname: t('hosts.hostname'), port: t('hosts.port') },
  };
  const formErrors = submitted ? validateHostDraft(form, validationMessages) : [];
  const errorFor = (key: string) =>
    formErrors.find((error) => error.fieldId === `host-${key}`)?.message;
  const create = useMutation(
    trpc.hosts.create.mutationOptions({
      onSuccess: () => {
        invalidate();
        setForm({ name: '', hostname: '', username: '', port: '22', defaultPath: '' });
        setSubmitted(false);
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const remove = useMutation(trpc.hosts.delete.mutationOptions({ onSuccess: invalidate }));
  const test = useMutation(
    trpc.hosts.test.mutationOptions({
      onSuccess: (result) =>
        result.ok
          ? toast.add({ title: `${result.latencyMs} ms · ${result.output.split('\n')[0]}` })
          : toast.add({ title: result.error ?? 'Connection failed' }),
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const field = (key: keyof typeof form, label: string, placeholder: string) => {
    const required = key === 'name' || key === 'hostname' || key === 'port';
    const error = errorFor(key);
    return (
      <label htmlFor={`host-${key}`} className="grid min-w-0 gap-1 text-xs">
        <span>
          {label}
          {required ? <RequiredMark /> : null}
        </span>
        {key === 'port' ? (
          <NumericInput
            id={`host-${key}`}
            aria-required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `host-${key}-error` : undefined}
            min={1}
            max={65535}
            placeholder={placeholder}
            value={Number(form.port) || 22}
            onChange={(next) => setForm({ ...form, port: String(next) })}
          />
        ) : (
          <Input
            id={`host-${key}`}
            aria-required={required || undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `host-${key}-error` : undefined}
            value={form[key]}
            placeholder={placeholder}
            onChange={(event) => setForm({ ...form, [key]: event.target.value })}
          />
        )}
        {error ? (
          <span id={`host-${key}-error`} className="text-destructive">
            {error}
          </span>
        ) : null}
      </label>
    );
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="[&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>{t('hosts.manage')}</DialogTitle>
        </DialogHeader>
        <div className="grid min-w-0 gap-2">
          {hosts
            .filter((host) => host.kind === 'ssh')
            .map((host) => (
              <div key={String(host.id)} className="flex items-center gap-2 text-sm">
                <Server className="size-4" />
                <span className="min-w-0 flex-1 truncate">
                  {host.name} · {host.username ? `${host.username}@` : ''}
                  {host.hostname}
                  {host.port !== 22 ? `:${host.port}` : ''}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => test.mutate({ hostId: host.id as number })}
                >
                  {t('hosts.test')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove.mutate({ id: host.id as number })}
                >
                  {t('hosts.delete')}
                </Button>
              </div>
            ))}
          <FormErrorSummary errors={formErrors} />
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
            {field('name', t('hosts.name'), 'server')}
            {field('hostname', t('hosts.hostname'), 'host.example')}
            {field('username', t('hosts.username'), 'username')}
            {field('port', t('hosts.port'), '22')}
            {field('defaultPath', t('hosts.defaultPath'), '~/projects')}
          </div>
        </div>
        <div className="max-h-[50vh] min-w-0 overflow-x-hidden overflow-y-auto pe-1">
          <SshIdentitySettings />
        </div>
        <DialogFooter>
          <Button
            disabled={create.isPending}
            onClick={() => {
              setSubmitted(true);
              const errors = validateHostDraft(form, validationMessages);
              const first = firstFormErrorFieldId(errors);
              if (first) {
                focusFormField(first);
                return;
              }
              create.mutate({
                name: form.name.trim(),
                hostname: form.hostname.trim(),
                username: form.username.trim() || null,
                port: Number(form.port),
                defaultPath: form.defaultPath.trim() || null,
              });
            }}
          >
            {t('hosts.add')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
