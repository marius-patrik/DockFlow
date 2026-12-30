import { useTRPC } from '@dockflow/lib/trpc';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { StoredMessage } from './api';
import { mirrorMessages } from './mirror-messages';
import { mirroredMessages } from './mirrored-messages';

/**
 * Mutable transcript for one conversation: seeded from the local mirror,
 * replaced by the server copy when it loads (server wins), mirrored back
 * on every change after that.
 */
export function useConversationHistory(conversationId: number, enabled: boolean) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...trpc.agent.messages.list.queryOptions({ conversationId }),
    enabled,
  });
  const [messages, setMessages] = useState<StoredMessage[]>(() => mirroredMessages(conversationId));
  const serverLoaded = useRef(false);

  useEffect(() => {
    if (!query.data || serverLoaded.current) return;
    serverLoaded.current = true;
    setMessages(query.data as StoredMessage[]);
  }, [query.data]);

  useEffect(() => {
    if (serverLoaded.current || query.isError) {
      mirrorMessages(conversationId, messages);
      // Keep the query cache current so a remount seeds from the latest
      // transcript instead of the pre-append server copy.
      queryClient.setQueryData(
        trpc.agent.messages.list.queryKey({ conversationId }),
        messages as never,
      );
    }
  }, [conversationId, messages, query.isError, queryClient, trpc]);

  return { messages, setMessages, query, serverLoaded: serverLoaded.current };
}
