import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import {
  EMPTY_FORM,
  type ServerForm,
} from '@dockflow/plugin-remote/components/RemoteServerSwitcher';
import type { RemoteSessionState } from '@dockflow/plugin-remote/functions/remote-servers/connect-remote-server';
import { disconnectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/disconnect-remote-server';
import { moveRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/move-remote-server';
import { planRemoteServerLogin } from '@dockflow/plugin-remote/functions/remote-servers/plan-remote-server-login';
import { removeRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/remove-remote-server';
import { forgetKnownHostKey } from '@dockflow/plugin-remote/functions/remote-servers/ssh-login/forget-known-host-key';
import { upsertRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/upsert-remote-server';
import { ArrowDown, ArrowUp, Pencil, Server, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { RemoteSessionState } from '@dockflow/plugin-remote/functions/remote-servers/connect-remote-server';
import { disconnectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/disconnect-remote-server';
import { moveRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/move-remote-server';
import { planRemoteServerLogin } from '@dockflow/plugin-remote/functions/remote-servers/plan-remote-server-login';
import {
  type RemoteServerEntry,
  type RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import { removeRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/remove-remote-server';
import { forgetKnownHostKey } from '@dockflow/plugin-remote/functions/remote-servers/ssh-login/forget-known-host-key';
import { upsertRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/upsert-remote-server';
import {
  EMPTY_FORM,
  type ServerForm,
} from '@dockflow/plugin-remote/components/RemoteServerSwitcher';
import { formFromEntry } from './RemoteServerSwitcher-form-from-entry';
import { useProbeToast } from './RemoteServerSwitcher-use-probe-toast';

export function ManageRemoteServers({
  registry,
  onCommit,
  onChoose,
}: {
  registry: RemoteServerRegistry;
  onCommit: (next: RemoteServerRegistry) => void;
  onChoose: (entry: RemoteServerEntry) => Promise<RemoteSessionState>;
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
    onCommit(next);
    setForm(EMPTY_FORM);
    setEditingId(null);
    // A new server, or an edit of the live one, connects immediately;
    // selection persists only if the endpoint actually moves.
    if (!editingId || saved.id === registry.activeServerId) void onChoose(saved);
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
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 truncate text-start"
                aria-label={t('remoteServers.select', { name: server.name })}
                onClick={() => void onChoose(server)}
              >
                {server.id === registry.activeServerId ? '● ' : ''}
                {server.name}{' '}
                <span className="text-muted-foreground">
                  {server.origin} · {t(`remoteServers.auth.${server.authMethod}`)} ·{' '}
                  {t(`remoteServers.transport.${server.transport}`)}
                </span>
              </Button>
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
                  if (server.id === registry.activeServerId) disconnectRemoteServer();
                  forgetKnownHostKey(server.id);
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
        {field('name', t('remoteServers.name'), 'Server')}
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
