import { currentOriginServer } from '@dockflow/plugin-remote/functions/remote-servers/current-origin-server';
import { disconnectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/disconnect-remote-server';
import { loadRemoteServerRegistry } from '@dockflow/plugin-remote/functions/remote-servers/load-remote-server-registry';
import { restorePersistedRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/restore-persisted-remote-server';
import { selectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/select-remote-server';
import { useActiveRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/use-active-remote-server';
import { useRemoteSessionState } from '@dockflow/plugin-remote/functions/remote-servers/use-remote-session-state';
import { ChevronDown, Globe, Plus, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ManageRemoteServers } from './RemoteServerSwitcher-manage-remote-servers';
import { useChooseRemoteServer } from './RemoteServerSwitcher-use-choose-remote-server';
import { useRemoteServerRegistry } from './RemoteServerSwitcher-use-remote-server-registry';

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
