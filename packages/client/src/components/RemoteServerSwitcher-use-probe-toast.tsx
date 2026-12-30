import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { probeRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/probe-remote-server';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';

export function useProbeToast() {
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
