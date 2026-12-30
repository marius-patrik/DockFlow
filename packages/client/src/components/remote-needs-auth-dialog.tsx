import { REGISTRY_CHANGED_EVENT } from '@dockflow/plugin-remote/components/RemoteServerSwitcher';
import { disconnectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/disconnect-remote-server';
import { loadRemoteServerRegistry } from '@dockflow/plugin-remote/functions/remote-servers/load-remote-server-registry';
import { recheckRemoteSession } from '@dockflow/plugin-remote/functions/remote-servers/recheck-remote-session';
import { saveRemoteServerRegistry } from '@dockflow/plugin-remote/functions/remote-servers/save-remote-server-registry';
import { selectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/select-remote-server';
import { useRemoteSessionState } from '@dockflow/plugin-remote/functions/remote-servers/use-remote-session-state';
import { useState } from 'react';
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
import { toast } from '@/components/ui/toast';
import { useAppStore } from '@/store/app-store';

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
  const setAuthDialogOpen = useAppStore((state) => state.setAuthDialogOpen);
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
