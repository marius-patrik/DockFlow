import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import { connectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/connect-remote-server';
import { loadRemoteServerRegistry } from '@dockflow/plugin-remote/functions/remote-servers/load-remote-server-registry';
import { selectRemoteServer } from '@dockflow/plugin-remote/functions/remote-servers/select-remote-server';
import { useCallback } from 'react';
import { useConnectToast } from './RemoteServerSwitcher-use-connect-toast';

/** Shared choose flow: connect first, persist only on a real switch. */
export function useChooseRemoteServer(commit: (next: RemoteServerRegistry) => void) {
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
