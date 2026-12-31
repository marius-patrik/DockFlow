import { useTranslation } from 'react-i18next';
import { ManageRemoteServers } from './RemoteServerSwitcher-manage-remote-servers';
import { useChooseRemoteServer } from './RemoteServerSwitcher-use-choose-remote-server';
import { useRemoteServerRegistry } from './RemoteServerSwitcher-use-remote-server-registry';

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
