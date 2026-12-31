import { cancelPendingHostKey } from '@dockflow/plugin-remote/functions/remote-servers/cancel-pending-host-key';
import { confirmPendingHostKey } from '@dockflow/plugin-remote/functions/remote-servers/confirm-pending-host-key';
import { useRemoteSessionState } from '@dockflow/plugin-remote/functions/remote-servers/use-remote-session-state';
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
