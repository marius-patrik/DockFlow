import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useSession } from '@/lib/auth-client';
import { endpointWsUrl } from '@/lib/remote-servers/active-endpoint';
import { useEndpointEpoch } from '@/lib/remote-servers/use-active-remote-server';
import { getSettingsValues } from '@/lib/settings';
import { watchBroadcastMatters } from '@/lib/workbench-options/watcher-exclude';

/**
 * Live file watching: while signed in, keep a WebSocket to /api/watch and
 * invalidate file-tree / git queries whenever the server reports changes.
 * Reconnects with exponential backoff; closes on sign-out/unmount.
 */
export function useFileWatch() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const signedIn = Boolean(session);
  // Reconnect against the new server on switch; cleanup closes the old socket.
  const endpointEpoch = useEndpointEpoch();

  useEffect(() => {
    void endpointEpoch; // dep: reconnect against the new server on switch
    if (!signedIn) return;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let closed = false;

    const invalidate = () => {
      void queryClient.invalidateQueries({
        predicate: (query) => {
          const head = query.queryKey[0];
          return (
            Array.isArray(head) &&
            (head[0] === 'git' || (head[0] === 'files' && head[1] === 'list'))
          );
        },
      });
    };

    const connect = () => {
      if (closed) return;
      socket = new WebSocket(endpointWsUrl('/api/watch'));
      socket.onopen = () => {
        attempts = 0;
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as {
            type?: string;
            paths?: unknown;
          };
          if (
            message.type === 'change' &&
            watchBroadcastMatters(message.paths, getSettingsValues()['files.watcherExclude'])
          ) {
            invalidate();
          }
        } catch {
          // Ignore malformed frames.
        }
      };
      socket.onclose = () => {
        if (closed) return;
        attempts += 1;
        const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempts, 5));
        reconnectTimer = setTimeout(connect, delay);
      };
      socket.onerror = () => socket?.close();
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [signedIn, queryClient, endpointEpoch]);
}
import { useSetting } from '@/lib/settings';
import { watcherChangeSurvives } from '@/lib/workbench-options/resolve-settings-batch4';
  const watcherExclude = useSetting('files.watcherExclude');
            type?: string | undefined;
          // files.watcherExclude: changes only under excluded globs
          // do not refresh Explorer / Source Control.
          if (message.type === 'change' && watcherChangeSurvives(watcherExclude, message.paths))
  }, [signedIn, queryClient, watcherExclude]);
