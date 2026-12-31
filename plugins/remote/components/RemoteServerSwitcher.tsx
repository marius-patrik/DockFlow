import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  DropdownMenuTrigger,
} from '@dockflow/lib/components/ui/dropdown-menu';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { detectShellKind } from '@dockflow/lib/detect-shell-kind';
import {
  DEFAULT_LOCAL_SERVER_ORIGIN,
  isNativeClientOrigin,
} from '@dockflow/lib/remote-servers/native-client-origin';
import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import { ArrowDown, ArrowUp, ChevronDown, Globe, Pencil, Plus, Server, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  cancelPendingHostKey,
  confirmPendingHostKey,
  connectRemoteServer,
  disconnectRemoteServer,
  type RemoteSessionState,
  recheckRemoteSession,
  restorePersistedRemoteServer,
} from '../functions/remote-servers/connect-remote-server';
import { currentOriginServer } from '../functions/remote-servers/current-origin-server';
import { probeRemoteServer } from '../functions/remote-servers/probe-remote-server';
import {
  moveRemoteServer,
  removeRemoteServer,
  selectRemoteServer,
  upsertRemoteServer,
} from '../functions/remote-servers/remote-server-registry-ops';
import { planRemoteServerLogin } from '../functions/remote-servers/remote-server-session';
import {
  loadRemoteServerRegistry,
  saveRemoteServerRegistry,
} from '../functions/remote-servers/remote-server-store';
import { shouldAutoOpenServerPicker } from '../functions/remote-servers/should-auto-open-server-picker';
import { forgetKnownHostKey } from '../functions/remote-servers/ssh-login/known-host-keys';
import {
  useActiveRemoteServer,
  useRemoteSessionState,
} from '../functions/remote-servers/use-active-remote-server';
import { getRemoteHost } from './remote-host/get-remote-host';

/**
 * Remote server picker/login UI (.agents/plans/remote-server-login.md):
 * the client-side registry of Dockflow environments the user can log
 * in to, wherever each server runs — via that machine's system login
 * or an SSH key. Starts empty; no server is built in or hardcoded.
 * Selecting an entry runs the session wiring (handshake ->
 * setActiveRemoteServer -> auth refetch -> epoch teardown); the
 * selection is persisted only once the endpoint actually moved, and
 * failure states say exactly why it did not. SSH-forward entries run
 * through the desktop shell runner (probe + TOFU + tunnel); the web
 * client reports `ssh-bootstrap-unavailable` instead of faking one.
 * `needs-auth` gets its own dialog: the endpoint already moved, so
 * signing in happens against that server — never a password here.
 */
export const REGISTRY_CHANGED_EVENT = 'dockflow:remote-servers-changed';
export const STARTUP_DISMISSED_KEY = 'dockflow.remote-servers.startup-dismissed.v1';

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

function useConnectToast() {
  const { t } = useTranslation();
  return useCallback(
    (state: RemoteSessionState) => {
      if (state.status === 'connected') {
        toast.add({ title: t('remoteServers.connected', { name: state.name }) });
      } else if (state.status === 'needs-auth') {
        toast.add({ title: t('remoteServers.needsAuth', { name: state.name }) });
      } else if (state.status === 'error') {
        toast.add({
          title: t(`remoteServers.failure.${state.kind}`, {
            name: state.name,
            error: state.error,
          }),
        });
      }
    },
    [t],
  );
}

/** Shared choose flow: connect first, persist only on a real switch. */
function useChooseRemoteServer(commit: (next: RemoteServerRegistry) => void) {
  const connectToast = useConnectToast();
  return useCallback(
    async (entry: RemoteServerEntry) => {
      const state = await connectRemoteServer(entry);
      if (state.status === 'connected' || state.status === 'needs-auth') {
        commit(selectRemoteServer(loadRemoteServerRegistry(), entry.id));
      }
      connectToast(state);
      return state;
    },
    [commit, connectToast],
  );
}

/** Shell element `remote-server-switcher`: pick the login target. */
export function RemoteServerSwitcher() {
  const { t } = useTranslation();
  const { registry, commit } = useRemoteServerRegistry();
  const [manageOpen, setManageOpen] = useState(false);
  const active = useActiveRemoteServer();
  // Seeded/selected current origin is this server: status names it
  // even though the seed is not made active (needs-auth trap).
  const thisServer =
    active ??
    currentOriginServer(registry, typeof location === 'undefined' ? null : location.origin);
  const session = useRemoteSessionState();
  const chooseEntry = useChooseRemoteServer(commit);

  useEffect(() => {
    fireAndForget('restore persisted remote server', restorePersistedRemoteServer());
  }, []);

  const choose = async (serverId: string) => {
    const entry = registry.servers.find((server) => server.id === serverId);
    if (entry) await chooseEntry(entry);
  };
  const disconnect = () => {
    disconnectRemoteServer();
    commit(selectRemoteServer(loadRemoteServerRegistry(), null));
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
          <span>{active?.name ?? t('remoteServers.thisServer')}</span>
          <span>{thisServer?.name ?? t('remoteServers.none')}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {registry.servers.length === 0 ? (
            <DropdownMenuItem disabled>{t('remoteServers.empty')}</DropdownMenuItem>
          ) : (
            <DropdownMenuRadioGroup
              value={thisServer?.id ?? ''}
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
          {session.status !== 'same-origin' ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled>
                {t(`remoteServers.status.${session.status}`, {
                  name: 'name' in session ? session.name : '',
                })}
              </DropdownMenuItem>
            </>
          ) : null}
          {active ? (
            <DropdownMenuItem onClick={disconnect}>
              {t('remoteServers.disconnect')}
            </DropdownMenuItem>
          ) : null}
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
          <ManageRemoteServers registry={registry} onCommit={commit} onChoose={chooseEntry} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Settings tab body: same manager, inline instead of in a dialog. */
export function RemoteServerSettings() {
  const { t } = useTranslation();
  const { registry, commit } = useRemoteServerRegistry();
  const chooseEntry = useChooseRemoteServer(commit);
  return (
    <div className="grid max-w-xl gap-3 p-4">
      <h2 className="text-sm font-medium">{t('remoteServers.title')}</h2>
      <p className="text-xs text-muted-foreground">{t('remoteServers.hint')}</p>
      <ManageRemoteServers registry={registry} onCommit={commit} onChoose={chooseEntry} />
    </div>
  );
}

/**
 * Startup selection: first run (empty registry) or servers saved but
 * none selected. On the web, dismissing continues on the current
 * origin without inventing a registry entry; the shell switcher
 * stays available. In the native shell there is no serving origin
 * to continue on — dismissing would strand the client on the asset
 * protocol (black screen) — so the picker stays until a server is
 * paired, offering the integrated local server first.
 */
export function RemoteServerStartupGate() {
  const { t } = useTranslation();
  const { registry, commit } = useRemoteServerRegistry();
  const chooseEntry = useChooseRemoteServer(commit);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return readScopedMirror(STARTUP_DISMISSED_KEY) === '1';
    } catch (error) {
      ignoreCaughtError(
        'read remote server picker dismissal',
        error,
        'an unreadable dismissal flag reads as not dismissed',
      );
      return false;
    }
  });
  useEffect(() => {
    fireAndForget('restore persisted remote server', restorePersistedRemoteServer());
  }, []);
  const currentOrigin = typeof location === 'undefined' ? null : location.origin;
  const native = detectShellKind() === 'native' || isNativeClientOrigin(currentOrigin);
  const needsSelection = shouldAutoOpenServerPicker(registry, currentOrigin);
  if (!needsSelection || (dismissed && !native)) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      writeScopedMirror(STARTUP_DISMISSED_KEY, '1');
    } catch {
      // Session-only dismissal is fine.
    }
  };
  const choose = async (entry: RemoteServerEntry) => {
    await chooseEntry(entry);
  };
  const chooseLocalServer = async () => {
    const candidate: RemoteServerEntry = {
      id: crypto.randomUUID(),
      name: t('remoteServers.localServerName'),
      origin: DEFAULT_LOCAL_SERVER_ORIGIN,
      authMethod: 'system-login',
      transport: 'direct',
      ssh: null,
      color: null,
      icon: null,
    };
    const next = upsertRemoteServer(registry, candidate);
    const saved = next.servers.find((server) => server.id === candidate.id);
    if (!saved) return;
    commit(next);
    await chooseEntry(saved);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !native && dismiss()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('remoteServers.startupTitle')}</DialogTitle>
          <DialogDescription>
            {registry.servers.length === 0
              ? native
                ? t('remoteServers.startupNative')
                : t('remoteServers.startupEmpty')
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
          <div className="grid gap-3">
            {native ? (
              <Button className="justify-start gap-2" onClick={() => void chooseLocalServer()}>
                <Server className="size-3.5" />
                {t('remoteServers.chooseLocalServer', { origin: DEFAULT_LOCAL_SERVER_ORIGIN })}
              </Button>
            ) : null}
            <ManageRemoteServers registry={registry} onCommit={commit} onChoose={chooseEntry} />
          </div>
        )}
        {native ? null : (
          <DialogFooter>
            <Button variant="ghost" onClick={dismiss}>
              {t('remoteServers.continueWithout')}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

export const EMPTY_FORM = {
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
export type ServerForm = typeof EMPTY_FORM;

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
  onChoose,
}: {
  registry: RemoteServerRegistry;
  onCommit: (next: RemoteServerRegistry) => void;
  onChoose: (entry: RemoteServerEntry) => Promise<RemoteSessionState>;
}) {
  const { t } = useTranslation();
  const probeToast = useProbeToast();
  const [form, setForm] = useState<ServerForm>(() =>
    registry.servers.length === 0 &&
    (detectShellKind() === 'native' ||
      isNativeClientOrigin(typeof location === 'undefined' ? null : location.origin))
      ? {
          ...EMPTY_FORM,
          name: t('remoteServers.localServerName'),
          origin: DEFAULT_LOCAL_SERVER_ORIGIN,
          authMethod: 'system-login',
        }
      : EMPTY_FORM,
  );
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
      <ChoiceSelect
        id={`remote-server-${key}`}
        value={form[key]}
        onValueChange={(event) => set(key)({ target: { value: event } })}
        className="h-8 rounded-md border bg-transparent px-2"
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </ChoiceSelect>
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

/**
 * TOFU host-key prompt (from the #111 plan): first-seen fingerprint
 * confirmation. A changed key never reaches this dialog — that is a
 * hard-stop error state in the wiring.
 */
export function RemoteHostKeyPromptDialog() {
  const { t } = useTranslation();
  const session = useRemoteSessionState();
  if (session.status !== 'host-key-prompt') return null;
  return (
    <Dialog open onOpenChange={(open) => !open && cancelPendingHostKey()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('remoteServers.hostKeyTitle', { name: session.name })}</DialogTitle>
          <DialogDescription>{t('remoteServers.hostKeyHint')}</DialogDescription>
        </DialogHeader>
        <code className="break-all inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs">
          {session.fingerprint}
        </code>
        <DialogFooter>
          <Button variant="ghost" onClick={() => cancelPendingHostKey()}>
            {t('remoteServers.hostKeyReject')}
          </Button>
          <Button onClick={() => void confirmPendingHostKey()}>
            {t('remoteServers.hostKeyTrust')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Needs-auth dialog: the switch succeeded (tunnel/endpoint moved,
 * selection persisted) but that server has no session for us yet.
 * Sign-in opens the normal account dialog, which now talks to that
 * server's origin; "check again" re-asks the server after sign-in.
 * Dismissing keeps the server active — the switcher status and the
 * account control remain the way back in.
 */
export function RemoteNeedsAuthDialog() {
  const { t } = useTranslation();
  const session = useRemoteSessionState();
  const setAuthDialogOpen = getRemoteHost().setAuthDialogOpen;
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  if (session.status !== 'needs-auth' || dismissedFor === session.serverId) return null;
  const disconnect = () => {
    disconnectRemoteServer();
    saveRemoteServerRegistry(selectRemoteServer(loadRemoteServerRegistry(), null));
    window.dispatchEvent(new Event(REGISTRY_CHANGED_EVENT));
  };
  const recheck = async () => {
    const next = await recheckRemoteSession();
    if (next.status === 'needs-auth') {
      toast.add({ title: t('remoteServers.needsAuthStill', { name: session.name }) });
    } else if (next.status === 'connected') {
      toast.add({ title: t('remoteServers.connected', { name: session.name }) });
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && setDismissedFor(session.serverId)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('remoteServers.needsAuthTitle', { name: session.name })}</DialogTitle>
          <DialogDescription>
            {t('remoteServers.needsAuthHint', { origin: session.origin })}
          </DialogDescription>
        </DialogHeader>
        {session.verifiedUsername ? (
          <p className="text-xs text-muted-foreground">
            {t('remoteServers.needsAuthVerified', { username: session.verifiedUsername })}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={disconnect}>
            {t('remoteServers.disconnect')}
          </Button>
          <Button variant="ghost" onClick={() => void recheck()}>
            {t('remoteServers.needsAuthRecheck')}
          </Button>
          <Button
            onClick={() => {
              setDismissedFor(session.serverId);
              setAuthDialogOpen(true);
            }}
          >
            {t('remoteServers.needsAuthSignIn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Session dialogs that must be mounted once at shell level. */
export function RemoteSessionDialogs() {
  return (
    <>
      <RemoteHostKeyPromptDialog />
      <RemoteNeedsAuthDialog />
    </>
  );
}
