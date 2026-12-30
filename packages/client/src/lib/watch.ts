import { closeSocketQuietly } from '@dockflow/lib/close-socket-quietly';
import { endpointWsUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { watcherChangeSurvives } from '@dockflow/lib/workbench-options/resolve-settings-batch4';
import { watchBroadcastMatters } from '@dockflow/plugin-preferences/functions/watcher-exclude';
import { useEndpointEpoch } from '@dockflow/plugin-remote/functions/remote-servers/use-active-remote-server';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { endpointWsUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { useEndpointEpoch } from '@dockflow/plugin-remote/functions/remote-servers/use-active-remote-server';
import { getSettingsValues, useSetting } from '@/lib/settings';
import { watchReconnectDelay } from '@/lib/watch-reconnect-delay';

/** A socket must stay open this long before the backoff counter resets. */
const STABLE_OPEN_MS = 5_000;

/**
 * Live file watching: while signed in, keep a WebSocket to /api/watch and
 * invalidate file-tree / git queries whenever the server reports changes.
 * Reconnects with exponential backoff; closes on sign-out/unmount.
 */
export function useFileWatch() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const signedIn = Boolean(session);
  const watcherExclude = useSetting('files.watcherExclude');
  // Read through a ref inside the socket handlers: a settings change must
  // not tear down and reopen the socket (closing a CONNECTING socket logs
  // "WebSocket is closed before the connection is established" per change).
  const watcherExcludeRef = useRef(watcherExclude);
  watcherExcludeRef.current = watcherExclude;
  // Reconnect against the new server on switch; cleanup closes the old socket.
  const endpointEpoch = useEndpointEpoch();

  useEffect(() => {
    void endpointEpoch; // dep: reconnect against the new server on switch
    if (!signedIn) return;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let stableTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let closed = false;

    const invalidate = () => {
      fireAndForget(
        'invalidate git and file list queries',
        queryClient.invalidateQueries({
          predicate: (query) => {
            const head = query.queryKey[0];
            return (
              Array.isArray(head) &&
              (head[0] === 'git' || (head[0] === 'files' && head[1] === 'list'))
            );
          },
        }),
      );
    };

    const connect = () => {
      if (closed) return;
      const current = new WebSocket(endpointWsUrl('/api/watch'));
      socket = current;
      current.onopen = () => {
        // Reset backoff only once the socket proves stable: a proxy 502
        // or open-then-drop flap must keep backing off, not retry at 1s.
        stableTimer = setTimeout(() => {
          attempts = 0;
        }, STABLE_OPEN_MS);
      };
      current.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as {
            type?: string | undefined;
            paths?: unknown;
          };
          // files.watcherExclude: changes only under excluded globs
          // do not refresh Explorer / Source Control. Both guards agree
          // on the glob engine; the reactive setting (via ref) keeps the
          // socket current while the live values cover frames in flight.
          if (
            message.type === 'change' &&
            watcherChangeSurvives(watcherExcludeRef.current, message.paths) &&
            watchBroadcastMatters(message.paths, getSettingsValues()['files.watcherExclude'])
          ) {
            invalidate();
          }
        } catch {
          // Ignore malformed frames.
        }
      };
      current.onclose = () => {
        if (stableTimer) clearTimeout(stableTimer);
        stableTimer = null;
        if (closed) return;
        attempts += 1;
        reconnectTimer = setTimeout(connect, watchReconnectDelay(attempts));
      };
      // No onerror handler: the browser logs the failure itself and
      // onclose always follows, which owns reconnect. Closing here while
      // CONNECTING only adds "closed before established" console spam.
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (stableTimer) clearTimeout(stableTimer);
      closeSocketQuietly(socket);
    };
  }, [signedIn, queryClient, endpointEpoch]);
}
