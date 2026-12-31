import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import type { RemoteSessionFailureKind, RemoteSessionState } from './connect-remote-server';
import { setState } from './connect-remote-server-set-state';

export function failure(
  entry: RemoteServerEntry,
  kind: RemoteSessionFailureKind,
  error: string,
  retryable: boolean,
): RemoteSessionState {
  return setState({
    status: 'error',
    serverId: entry.id,
    name: entry.name,
    kind,
    error,
    retryable,
  });
}
