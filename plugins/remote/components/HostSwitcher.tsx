import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { fetchAllHostPages } from '@/lib/fetch-all-host-pages';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import type { HostInfo } from '@/lib/host-types';
import { openPanel } from '@/lib/layout';
import { isShellElementVisible } from '@/lib/shell-layout';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { validateHostDraft } from '@/lib/validate-host-draft';
import { useAppStore } from '@/store/app-store';
} from '@dockflow/lib/components/ui/dropdown-menu';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import type { HostInfo } from '@dockflow/lib/host-types';
import { validateHostDraft } from '@dockflow/lib/validate-host-draft';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Monitor, Server, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getRemoteHost } from './remote-host/get-remote-host';
import { SshIdentitySettings } from './SshIdentitySettings';

/**
 * Host switcher (account menu by default; shell element `host-switcher`
 * placeable in any bar instead):
 * one button + menu for the SSH host every host-bound feature follows
 * (.agents/notes/plans/ssh-hosts.md). Local is the built-in default; the menu's
 * Manage item configures hosts: add/edit/delete/test, and the
 * account's own SSH identity (config import + keys).
 */
function useHosts() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const list = useQuery({
    queryKey: trpc.hosts.list.queryKey(),
    queryFn: () =>
      fetchAllHostPages((cursor) =>
        client.hosts.list.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: Boolean(session),
  });
  const trpc = getRemoteHost().useRemoteApi();
  const { data: session } = getRemoteHost().useSession();
  const list = useQuery({ ...trpc.hosts.list.queryOptions(), enabled: Boolean(session) });
  const invalidate = () => {
    fireAndForget(
      'invalidate hosts queries',
      queryClient.invalidateQueries(trpc.hosts.pathFilter()),
    );
  };
  const setActive = useMutation(
    trpc.hosts.setActive.mutationOptions({
      onSuccess: (_data, variables) => {
        invalidate();
        // Host-bound surfaces refetch against the new host.
        void queryClient.invalidateQueries();
        const host = list.data?.hosts.find(
          (entry) => entry.id === (variables ? variables.hostId : undefined),
        );
        toast.add({ title: t('hosts.switched', { name: host?.name ?? 'Local' }) });
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  return { t, session, list, setActive };
}

export function HostSwitcher() {
  const { t, session, list, setActive } = useHosts();
  const [manageOpen, setManageOpen] = useState(false);
  if (!session || !list.data) return null;
  const active = list.data.hosts.find((host) => host.id === list.data.activeId);
  return (
    <>
      <DropdownMenu>
        <Tip content={t('hosts.switch')}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="h-(--chrome-element-height) gap-1 px-1.5"
                data-status-segment={active?.kind === 'ssh' ? 'remote' : undefined}
                aria-label={t('hosts.switch')}
              />
            }
          >
            {active?.kind === 'ssh' ? (
              <Server className="size-3.5" />
            ) : (
              <Monitor className="size-3.5" />
            )}
            <span>{active?.name ?? 'Local'}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            value={String(list.data.activeId)}
            onValueChange={(value) =>
              setActive.mutate({ hostId: value === 'local' ? 'local' : Number(value) })
            }
          >
            {list.data.hosts.map((host) => (
              <DropdownMenuRadioItem key={String(host.id)} value={String(host.id)}>
                {host.kind === 'ssh' ? <Server /> : <Monitor />}
                {host.name}
                {host.hostname ? (
                  <span className="text-muted-foreground">
                    {host.username ? `${host.username}@` : ''}
                    {host.hostname}
                  </span>
                ) : null}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => getRemoteHost().openPanel('remote')}>
            <Settings2 />
            {t('remote.title')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setManageOpen(true)}>
            <Settings2 />
            {t('hosts.manage')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ManageHostsDialog open={manageOpen} onOpenChange={setManageOpen} hosts={list.data.hosts} />
    </>
  );
}

/**
 * Host selector inside the account menu (Dockflow layout default,
 * 2026-12-29). Hidden when the host-switcher shell element is
 * placed in a visible region instead — one selector, configurable
 * placement, never duplicated.
 */
export function AccountHostMenu() {
  const { t, session, list, setActive } = useHosts();
  const placedInBar = getRemoteHost().useHostSwitcherPlaced();
  if (!session || !list.data || placedInBar) return null;
  const active = list.data.hosts.find((host) => host.id === list.data.activeId);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {active?.kind === 'ssh' ? <Server className="size-4" /> : <Monitor className="size-4" />}
        {t('hosts.switch')}
        <span className="ms-auto text-xs text-muted-foreground">{active?.name ?? 'Local'}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup
          value={String(list.data.activeId)}
          onValueChange={(value) =>
            setActive.mutate({ hostId: value === 'local' ? 'local' : Number(value) })
          }
        >
          {list.data.hosts.map((host) => (
            <DropdownMenuRadioItem key={String(host.id)} value={String(host.id)}>
              {host.kind === 'ssh' ? <Server /> : <Monitor />}
              {host.name}
              {host.hostname ? (
                <span className="text-muted-foreground">
                  {host.username ? `${host.username}@` : ''}
                  {host.hostname}
                </span>
              ) : null}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => getRemoteHost().openPanel('remote')}>
          <Settings2 />
          {t('remote.title')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openManageHostsDialog()}>
          <Settings2 />
          {t('hosts.manage')}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

const MANAGE_HOSTS_EVENT = 'dockflow:manage-hosts';

function openManageHostsDialog(): void {
  window.dispatchEvent(new CustomEvent(MANAGE_HOSTS_EVENT));
}

/**
 * App-level host for the manage-hosts dialog: the account-menu copy
 * unmounts when its dropdown closes, so the dialog state lives here
 * (mounted once in App) and menu items dispatch an event.
 */
export function ManageHostsHost() {
  const { session, list } = useHosts();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(MANAGE_HOSTS_EVENT, onOpen);
    return () => window.removeEventListener(MANAGE_HOSTS_EVENT, onOpen);
  }, []);
  if (!session || !list.data) return null;
  return <ManageHostsDialog open={open} onOpenChange={setOpen} hosts={list.data.hosts} />;
}

function ManageHostsDialog({
  open,
  onOpenChange,
  hosts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hosts: HostInfo[];
}) {
  const { t } = useTranslation();
  const trpc = getRemoteHost().useRemoteApi();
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
