import { ArrowDown, ArrowUp, ChevronDown, Globe, Pencil, Plus, Server, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { probeRemoteServer } from '@/lib/remote-servers/probe-remote-server';
import {
  activeRemoteServer,
  moveRemoteServer,
  removeRemoteServer,
  selectRemoteServer,
  upsertRemoteServer,
} from '@/lib/remote-servers/remote-server-registry-ops';
import { planRemoteServerLogin } from '@/lib/remote-servers/remote-server-session';
import {
  loadRemoteServerRegistry,
  saveRemoteServerRegistry,
} from '@/lib/remote-servers/remote-server-store';
import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@/lib/remote-servers/remote-server-types';

/**
 * Remote server picker/login UI (docs/plans/remote-server-login.md):
 * the client-side registry of Dockflow environments the user can log
 * in to, wherever each server runs — via that machine's system login
 * or an SSH key. Starts empty; no server is built in or hardcoded.
 * Selecting an entry records the choice and probes its health
 * endpoint. Re-pointing auth/tRPC/WebSockets and executing the SSH
 * bootstrap are later slices, so this never pretends a login already
 * happened (the hint text says so).
 */
const REGISTRY_CHANGED_EVENT = 'dockflow:remote-servers-changed';
const STARTUP_DISMISSED_KEY = 'dockflow.remote-servers.startup-dismissed.v1';

function useRemoteServerRegistry() {
  const [registry, setRegistry] = useState<RemoteServerRegistry>(() => loadRemoteServerRegistry());
  useEffect(() => {
    const reload = () => setRegistry(loadRemoteServerRegistry());
    window.addEventListener(REGISTRY_CHANGED_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(REGISTRY_CHANGED_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);
  const commit = useCallback((next: RemoteServerRegistry) => {
    setRegistry(next);
    saveRemoteServerRegistry(next);
    window.dispatchEvent(new Event(REGISTRY_CHANGED_EVENT));
  }, []);
  return { registry, commit };
}

function useProbeToast() {
  const { t } = useTranslation();
  return useCallback(
    async (entry: RemoteServerEntry) => {
      const probe = await probeRemoteServer(entry);
      toast.add({
        title: probe.ok
          ? t('remoteServers.reachable', { name: entry.name })
          : t('remoteServers.unreachable', {
              name: entry.name,
              error: probe.error ?? `HTTP ${probe.status}`,
            }),
      });
      return probe;
    },
    [t],
  );
}

/** Shell element `remote-server-switcher`: pick the login target. */
export function RemoteServerSwitcher() {
  const { t } = useTranslation();
  const { registry, commit } = useRemoteServerRegistry();
  const probeToast = useProbeToast();
  const [manageOpen, setManageOpen] = useState(false);
  const active = activeRemoteServer(registry);

  const choose = async (serverId: string) => {
    const next = selectRemoteServer(registry, serverId);
    commit(next);
    const entry = activeRemoteServer(next);
    if (entry) await probeToast(entry);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="sm"
              className="h-(--chrome-element-height) gap-1 px-1.5"
              aria-label={t('remoteServers.switch')}
            />
          }
        >
          <Globe className="size-3.5" style={active?.color ? { color: active.color } : undefined} />
          <span>{active?.name ?? t('remoteServers.none')}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {registry.servers.length === 0 ? (
            <DropdownMenuItem disabled>{t('remoteServers.empty')}</DropdownMenuItem>
          ) : (
            <DropdownMenuRadioGroup
              value={registry.activeServerId ?? ''}
              onValueChange={(value) => void choose(value)}
            >
              {registry.servers.map((server) => (
                <DropdownMenuRadioItem key={server.id} value={server.id}>
                  <Server />
                  {server.name}
                  <span className="text-muted-foreground">{server.origin}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setManageOpen(true)}>
            <Plus />
            {t('remoteServers.manage')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={manageOpen} onOpenChange={setManageOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('remoteServers.title')}</DialogTitle>
            <DialogDescription>{t('remoteServers.hint')}</DialogDescription>
          </DialogHeader>
          <ManageRemoteServers registry={registry} onCommit={commit} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Settings tab body: same manager, inline instead of in a dialog. */
export function RemoteServerSettings() {
  const { t } = useTranslation();
  const { registry, commit } = useRemoteServerRegistry();
  return (
    <div className="grid max-w-xl gap-3 p-4">
      <h2 className="text-sm font-medium">{t('remoteServers.title')}</h2>
      <p className="text-xs text-muted-foreground">{t('remoteServers.hint')}</p>
      <ManageRemoteServers registry={registry} onCommit={commit} />
    </div>
  );
}

/**
 * Startup selection: first run (empty registry) or servers saved but
 * none selected. Dismissing continues on the current origin without
 * inventing a registry entry; the shell switcher stays available.
 */
export function RemoteServerStartupGate() {
  const { t } = useTranslation();
  const { registry, commit } = useRemoteServerRegistry();
  const probeToast = useProbeToast();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(STARTUP_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const needsSelection = !activeRemoteServer(registry);
  if (dismissed || !needsSelection) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(STARTUP_DISMISSED_KEY, '1');
    } catch {
      // Session-only dismissal is fine.
    }
  };
  const choose = async (entry: RemoteServerEntry) => {
    commit(selectRemoteServer(registry, entry.id));
    await probeToast(entry);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && dismiss()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('remoteServers.startupTitle')}</DialogTitle>
          <DialogDescription>
            {registry.servers.length === 0
              ? t('remoteServers.startupEmpty')
              : t('remoteServers.startupPick')}
          </DialogDescription>
        </DialogHeader>
        {registry.servers.length > 0 ? (
          <div className="grid gap-1">
            {registry.servers.map((server) => (
              <Button
                key={server.id}
                variant="outline"
                className="justify-start gap-2"
                onClick={() => void choose(server)}
              >
                <Server className="size-3.5" />
                {server.name}
                <span className="text-muted-foreground">{server.origin}</span>
              </Button>
            ))}
          </div>
        ) : (
          <ManageRemoteServers registry={registry} onCommit={commit} />
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={dismiss}>
            {t('remoteServers.continueWithout')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const EMPTY_FORM = {
  name: '',
  origin: '',
  authMethod: 'ssh-key',
  transport: 'direct',
  sshHostname: '',
  sshUsername: '',
  sshPort: '22',
  sshAlias: '',
  sshIdentityFile: '',
  sshProxyJump: '',
  color: '',
  icon: '',
};
type ServerForm = typeof EMPTY_FORM;

function formFromEntry(entry: RemoteServerEntry): ServerForm {
  return {
    name: entry.name,
    origin: entry.origin,
    authMethod: entry.authMethod,
    transport: entry.transport,
    sshHostname: entry.ssh?.hostname ?? '',
    sshUsername: entry.ssh?.username ?? '',
    sshPort: String(entry.ssh?.port ?? 22),
    sshAlias: entry.ssh?.alias ?? '',
    sshIdentityFile: entry.ssh?.identityFile ?? '',
    sshProxyJump: entry.ssh?.proxyJump ?? '',
    color: entry.color ?? '',
    icon: entry.icon ?? '',
  };
}

function ManageRemoteServers({
  registry,
  onCommit,
}: {
  registry: RemoteServerRegistry;
  onCommit: (next: RemoteServerRegistry) => void;
}) {
  const { t } = useTranslation();
  const probeToast = useProbeToast();
  const [form, setForm] = useState<ServerForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const set = (key: keyof ServerForm) => (event: { target: { value: string } }) =>
    setForm({ ...form, [key]: event.target.value });

  const save = () => {
    const hasSsh = Boolean(form.sshHostname.trim() || form.sshAlias.trim());
    const candidate = {
      id: editingId ?? crypto.randomUUID(),
      name: form.name,
      origin: form.origin,
      authMethod: form.authMethod,
      transport: form.transport,
      ssh: hasSsh
        ? {
            hostname: form.sshHostname,
            username: form.sshUsername || null,
            port: Number(form.sshPort) || 22,
            alias: form.sshAlias || null,
            identityFile: form.sshIdentityFile || null,
            proxyJump: form.sshProxyJump || null,
          }
        : null,
      color: form.color || null,
      icon: form.icon || null,
    };
    const next = upsertRemoteServer(registry, candidate);
    const saved = next.servers.find((server) => server.id === candidate.id);
    // ssh-forward without a usable SSH target can never log in.
    if (next === registry || !saved || !planRemoteServerLogin(saved)) {
      toast.add({ title: t('remoteServers.invalid') });
      return;
    }
    onCommit(editingId ? next : selectRemoteServer(next, saved.id));
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const field = (key: keyof ServerForm, label: string, placeholder = '') => (
    <label htmlFor={`remote-server-${key}`} className="grid gap-1 text-xs">
      <span>{label}</span>
      <Input
        id={`remote-server-${key}`}
        value={form[key]}
        placeholder={placeholder}
        onChange={set(key)}
      />
    </label>
  );
  const select = (key: 'authMethod' | 'transport', label: string, options: [string, string][]) => (
    <label htmlFor={`remote-server-${key}`} className="grid gap-1 text-xs">
      <span>{label}</span>
      <select
        id={`remote-server-${key}`}
        value={form[key]}
        onChange={set(key)}
        className="h-8 rounded-md border bg-transparent px-2"
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="grid gap-3">
      {registry.servers.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('remoteServers.empty')}</p>
      ) : (
        <div className="grid gap-1">
          {registry.servers.map((server, index) => (
            <div key={server.id} className="flex items-center gap-1 text-xs">
              <Server
                className="size-3.5 shrink-0"
                style={server.color ? { color: server.color } : undefined}
              />
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left"
                aria-label={t('remoteServers.select', { name: server.name })}
                onClick={() => onCommit(selectRemoteServer(registry, server.id))}
              >
                {server.id === registry.activeServerId ? '● ' : ''}
                {server.name}{' '}
                <span className="text-muted-foreground">
                  {server.origin} · {t(`remoteServers.auth.${server.authMethod}`)} ·{' '}
                  {t(`remoteServers.transport.${server.transport}`)}
                </span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                disabled={index === 0}
                aria-label={t('remoteServers.moveUp', { name: server.name })}
                onClick={() => onCommit(moveRemoteServer(registry, server.id, -1))}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={index === registry.servers.length - 1}
                aria-label={t('remoteServers.moveDown', { name: server.name })}
                onClick={() => onCommit(moveRemoteServer(registry, server.id, 1))}
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void probeToast(server)}>
                {t('remoteServers.test')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('remoteServers.edit', { name: server.name })}
                onClick={() => {
                  setEditingId(server.id);
                  setForm(formFromEntry(server));
                }}
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t('remoteServers.remove', { name: server.name })}
                onClick={() => {
                  if (editingId === server.id) {
                    setEditingId(null);
                    setForm(EMPTY_FORM);
                  }
                  onCommit(removeRemoteServer(registry, server.id));
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-2">
        {field('name', t('remoteServers.name'), 'Mac')}
        {field('origin', t('remoteServers.origin'), 'https://host.example:8443')}
        {select('authMethod', t('remoteServers.authLabel'), [
          ['ssh-key', t('remoteServers.auth.ssh-key')],
          ['system-login', t('remoteServers.auth.system-login')],
        ])}
        {select('transport', t('remoteServers.transportLabel'), [
          ['direct', t('remoteServers.transport.direct')],
          ['tailscale', t('remoteServers.transport.tailscale')],
          ['ssh-forward', t('remoteServers.transport.ssh-forward')],
        ])}
        {field('sshHostname', t('remoteServers.sshHostname'), 'host.example')}
        {field('sshUsername', t('remoteServers.sshUsername'))}
        {field('sshPort', t('remoteServers.sshPort'), '22')}
        {field('sshAlias', t('remoteServers.sshAlias'))}
        {field('sshIdentityFile', t('remoteServers.sshIdentityFile'), '~/.ssh/id_ed25519')}
        {field('sshProxyJump', t('remoteServers.sshProxyJump'))}
        {field('color', t('remoteServers.color'))}
        {field('icon', t('remoteServers.icon'))}
      </div>
      <div className="flex gap-2">
        <Button onClick={save}>
          {editingId ? t('remoteServers.save') : t('remoteServers.add')}
        </Button>
        {editingId ? (
          <Button
            variant="ghost"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
            }}
          >
            {t('remoteServers.cancelEdit')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
