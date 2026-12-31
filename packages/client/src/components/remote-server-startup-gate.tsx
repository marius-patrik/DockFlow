import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { STARTUP_DISMISSED_KEY } from '@dockflow/plugin-remote/components/RemoteServerSwitcher';
import { restorePersistedRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/restore-persisted-remote-server';
import { shouldAutoOpenServerPicker } from '@dockflow/plugin-remote/functions/remote-servers/should-auto-open-server-picker';
import { Server } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { ManageRemoteServers } from './RemoteServerSwitcher-manage-remote-servers';
import { useChooseRemoteServer } from './RemoteServerSwitcher-use-choose-remote-server';
import { useRemoteServerRegistry } from './RemoteServerSwitcher-use-remote-server-registry';

/**
 * Startup selection: first run (empty registry) or servers saved but
 * none selected. Dismissing continues on the current origin without
 * inventing a registry entry; the shell switcher stays available.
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
  const needsSelection = shouldAutoOpenServerPicker(
    registry,
    typeof location === 'undefined' ? null : location.origin,
  );
  if (dismissed || !needsSelection) return null;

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
          <ManageRemoteServers registry={registry} onCommit={commit} onChoose={chooseEntry} />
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
