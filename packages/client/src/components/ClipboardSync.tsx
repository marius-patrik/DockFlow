import { setCurrentAccount } from '@dockflow/lib/account-epoch';
import { useEffect, useRef } from 'react';
import { useSession } from '@/lib/auth-client';
import {
  mergeServerClipboard,
  setClipboardAccount,
  setClipboardSyncHandler,
} from '@/lib/clipboard';
import { fetchAllClipboardItems } from '@/lib/clipboard/fetch-all-clipboard-items';
import { sessionUserId } from '@/lib/session-user-id';
import { useTRPCClient } from '@/lib/trpc';

/** Account sync wiring for clipboard history. Kept separate from the
 * manager dialog so the dialog chunk lazy-loads on first open. */
export function ClipboardSync() {
  const client = useTRPCClient();
  const { data: session } = useSession();
  const userId = sessionUserId(session);
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    // Mirror ownership follows the account: swap history to this
    // account's copy before any sync (.agents/requirements/async-ownership.md).
    const epoch = setCurrentAccount(userId);
    setClipboardAccount(userId);
    if (!userId) {
      setClipboardSyncHandler(null);
      loadedFor.current = null;
      return;
    }
    setClipboardSyncHandler({
      add: async (item) => {
        const row = await client.clipboard.add.mutate({
          kind: item.kind,
          text: item.text,
          html: item.html,
          imageDataUrl: item.imageDataUrl,
          preview: item.preview,
          source: item.source,
          pinned: item.pinned,
          hash: item.hash,
        });
        return row.id;
      },
      remove: async (serverId) => {
        await client.clipboard.remove.mutate({ id: serverId });
      },
      setPinned: async (serverId, pinned) => {
        await client.clipboard.setPinned.mutate({ id: serverId, pinned });
      },
      clear: async (keepPinned) => {
        await client.clipboard.clear.mutate({ keepPinned });
      },
      prune: async (limit) => {
        await client.clipboard.prune.mutate({ limit });
      },
    });
    if (loadedFor.current !== userId) {
      loadedFor.current = userId;
      // Page through the whole server history (keyset cursor,
      // database.md §22) so sync is not capped at the first page.
      fetchAllClipboardItems((cursor) =>
        client.clipboard.list.query({ limit: 500, ...(cursor ? { cursor } : {}) }),
      )
        .then((rows) => {
          mergeServerClipboard(
            rows.map((row) => ({
              localId: `clip-server-${row.id}`,
              serverId: row.id,
              kind: row.kind,
              text: row.text,
              html: row.html,
              imageDataUrl: row.imageDataUrl,
              preview: row.preview,
              source: row.source,
              pinned: row.pinned,
              hash: row.hash,
              createdAt: row.createdAt,
              updatedAt: row.updatedAt,
            })),
            epoch,
          );
        })
        .catch(() => {
          // Table not pushed yet / offline: local history still works.
          loadedFor.current = null;
        });
    }
    return () => setClipboardSyncHandler(null);
  }, [userId, client]);

  return null;
}
