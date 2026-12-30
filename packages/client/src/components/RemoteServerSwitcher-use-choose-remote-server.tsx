import { useCallback } from 'react';
import { connectRemoteServer } from '@/lib/remote-servers/connect-remote-server';
import { loadRemoteServerRegistry } from '@/lib/remote-servers/load-remote-server-registry';
import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@/lib/remote-servers/remote-server-types';
import { selectRemoteServer } from '@/lib/remote-servers/select-remote-server';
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
