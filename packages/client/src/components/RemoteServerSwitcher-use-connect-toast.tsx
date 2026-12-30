import type { RemoteSessionState } from '@dockflow/plugin-remote/functions/remote-servers/connect-remote-server';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';

export function useConnectToast() {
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
