import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { isUnauthorized, PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { toast } from '@dockflow/lib/components/ui/toast';
import { downloadText } from '@dockflow/lib/download';
import {
  conversationExportFilename,
  conversationMarkdown,
} from '@dockflow/lib/panel-ux/conversation-markdown';
import { groupConversations } from '@dockflow/lib/panel-ux/group-conversations';
import { confirmDestructiveEnabled, useSetting } from '@dockflow/lib/settings';
import { recordRecentEntity } from '@dockflow/lib/switcher/record-recent-entity';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AcpView } from './agent/acp-view';
import { AgentEmptyState } from './agent/agent-empty-state';
import { AgentView } from './agent/agent-view';
import {
  type AcpAgent,
  type Conversation,
  conversationTitle,
  loadMirror,
  saveMirror,
} from '@/components/agent/api';
import { AssistantView } from '@/components/agent/assistant-view';
import { ConversationDialogs } from '@/components/agent/conversation-dialogs';
import { ConversationSidebar } from '@/components/agent/conversation-sidebar';
import { useAgentContributions } from '@/components/agent/use-agent-contributions';
import { isUnauthorized, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { toast } from '@/components/ui/toast';
import { showUndoToast } from '@/components/undo-toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { downloadText } from '@/lib/document';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import {
  conversationExportFilename,
  conversationMarkdown,
} from '@/lib/panel-ux/conversation-markdown';
import { groupConversations } from '@/lib/panel-ux/group-conversations';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { recordRecentEntity } from '@/lib/switcher/record-recent-entity';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
} from './agent/api';
import { AssistantView } from './agent/assistant-view';
import { ConversationDialogs } from './agent/conversation-dialogs';
import { ConversationSidebar } from './agent/conversation-sidebar';
import { useAgentContributions } from './agent/use-agent-contributions';
import { getAgentHost } from './agent-host/get-agent-host';

/**
 * Agent panel: model agents (LiteLLM gateway via /api/agent), ACP coding
 * agents, and the pinned Assistant conversation. Conversation sidebar mirrors
 * the Database panel's shell-surface sidebar; tools live in the titlebar
 * via toolbar contributions, the model/agent picker in the composer.
 */

export function AgentPanel() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = getAgentHost().useSession();
  const trpc = getAgentHost().useAgentApi();
  const client = getAgentHost().useAgentClient();
  const queryClient = useQueryClient();

  const defaultModelSetting = useSetting<unknown>('agent.defaultModel');
  const systemSetting = useSetting<unknown>('agent.systemPrompt');
  const temperatureSetting = useSetting<unknown>('agent.temperature');
  const system = typeof systemSetting === 'string' ? systemSetting : '';
  const temperature = typeof temperatureSetting === 'number' ? temperatureSetting : 0.7;

  const [mirror] = useState(loadMirror);
  const [model, setModel] = useState(
    mirror.model || (typeof defaultModelSetting === 'string' ? defaultModelSetting : ''),
  );
  const modelTouched = useRef(Boolean(mirror.model));
  useEffect(() => {
    if (!modelTouched.current && typeof defaultModelSetting === 'string' && defaultModelSetting) {
      setModel(defaultModelSetting);
    }
  }, [defaultModelSetting]);

  const [selectedId, setSelectedId] = useState<number | null>(mirror.selectedId);
  const [search, setSearch] = useState('');
  const [renameTarget, setRenameTarget] = useState<Conversation | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => readScopedMirror('dockflow-chat-sidebar') !== 'closed',
  );
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const stored = Number(readScopedMirror('dockflow-chat-sidebar-width'));
    return stored >= 180 && stored <= 420 ? stored : 240;
  });
  const toggleSidebar = () =>
    setSidebarOpen((open) => {
      writeScopedMirror('dockflow-chat-sidebar', open ? 'closed' : 'open');
      return !open;
    });

  const enabled = Boolean(session);
  const conversationsQuery = useQuery({
    queryKey: trpc.agent.conversations.list.queryKey(),
    // Page through every conversation (keyset cursor, database.md
    // §22) so the sidebar is never capped at the first page.
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.agent.conversations.list.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
    enabled,
    ...(mirror.conversations.length > 0 ? { placeholderData: mirror.conversations } : {}),
  });
  const modelsQuery = useQuery({ ...trpc.agent.models.queryOptions(), enabled });
  const agentsQuery = useQuery({ ...trpc.acp.agents.queryOptions(), enabled });
  const assistantQuery = useQuery({ ...trpc.assistant.status.queryOptions(), enabled });
  const trashQuery = useQuery({
    queryKey: trpc.agent.conversations.trash.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.agent.conversations.trash.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
    enabled,
  });

  const conversations = useMemo(
    () => (conversationsQuery.data ?? mirror.conversations) as Conversation[],
    [conversationsQuery.data, mirror.conversations],
  );
  const agents = (agentsQuery.data ?? []) as AcpAgent[];
  const assistantAvailable = assistantQuery.data?.available ?? false;
  const assistantConversation = conversations.find((entry) => entry.kind === 'assistant') ?? null;
  const selected = conversations.find((entry) => entry.id === selectedId) ?? null;

  useEffect(() => {
    if (conversationsQuery.data) {
      saveMirror({ conversations: conversationsQuery.data as Conversation[] });
    }
  }, [conversationsQuery.data]);

  const invalidateConversations = useCallback(() => {
    fireAndForget(
      'invalidate agent conversations list queries',
      queryClient.invalidateQueries(trpc.agent.conversations.list.queryFilter()),
    );
    fireAndForget(
      'invalidate agent conversations trash queries',
      queryClient.invalidateQueries(trpc.agent.conversations.trash.queryFilter()),
    );
  }, [queryClient, trpc]);

  const select = useCallback((conversation: Conversation | null) => {
    if (conversation) {
      recordRecentEntity({
        kind: 'chat',
        id: String(conversation.id),
        label: conversation.title.trim() || `#${conversation.id}`,
      });
    }
    setSelectedId(conversation?.id ?? null);
    saveMirror({ selectedId: conversation?.id ?? null });
    if (conversation?.model) {
      modelTouched.current = true;
      setModel(conversation.model);
      saveMirror({ model: conversation.model });
    }
  }, []);

  // Agent notification deep link: select the conversation it names.
  const conversationRequest = getAgentHost().useConversationRequest();
  const handledConversationRequest = useRef<number | null>(null);
  useEffect(() => {
    if (!conversationRequest || handledConversationRequest.current === conversationRequest.nonce) {
      return;
    }
    const target = conversations.find((entry) => entry.id === conversationRequest.id);
    if (!target) return;
    handledConversationRequest.current = conversationRequest.nonce;
    select(target);
  }, [conversationRequest, conversations, select]);

  // Keep the selection valid once the server list lands: Assistant first,
  // then the most recently updated conversation. Only re-validate when a
  // fresh list arrives, so selecting a just-created conversation (not in
  // the cached list yet) is not reverted before the refetch lands.
  const validatedListRef = useRef<unknown>(null);
  useEffect(() => {
    if (!conversationsQuery.data) return;
    if (validatedListRef.current === conversationsQuery.data) return;
    validatedListRef.current = conversationsQuery.data;
    if (selectedId !== null && conversations.some((entry) => entry.id === selectedId)) return;
    const fallback =
      conversations.find((entry) => entry.kind === 'assistant') ?? conversations[0] ?? null;
    if (fallback) select(fallback);
    else if (selectedId !== null) setSelectedId(null);
  }, [conversationsQuery.data, conversations, selectedId, select]);

  const createConversation = async (
    kind: Conversation['kind'],
    agent?: AcpAgent,
  ): Promise<Conversation | null> => {
    try {
      const created = (await client.agent.conversations.create.mutate({
        kind,
        // Agent titles auto-generate from the first message when empty.
        title:
          kind === 'assistant'
            ? 'Assistant'
            : kind === 'acp'
              ? (agent?.label ?? 'Agent')
              : undefined,
        model: kind === 'agent' && model ? model : null,
        agentId: kind === 'acp' ? (agent?.id ?? null) : null,
      })) as Conversation;
      invalidateConversations();
      select(created);
      return created;
    } catch (error) {
      toast.add({
        title: 'Could not create conversation',
        description: error instanceof Error ? error.message : undefined,
      });
      return null;
    }
  };

  // Pinned Assistant conversation: created on first open when the bridge is
  // available for this account.
  const assistantCreateAttempted = useRef(false);
  useEffect(() => {
    if (!assistantAvailable || !conversationsQuery.data || assistantConversation) return;
    if (assistantCreateAttempted.current) return;
    assistantCreateAttempted.current = true;
    fireAndForget(
      'create assistant conversation',
      (async () => {
        try {
          await client.agent.conversations.create.mutate({ kind: 'assistant', title: 'Assistant' });
          invalidateConversations();
        } catch {
          // Sidebar keeps showing the unavailable note; next open retries.
          assistantCreateAttempted.current = false;
        }
      })(),
    );
  }, [
    assistantAvailable,
    conversationsQuery.data,
    assistantConversation,
    client,
    invalidateConversations,
  ]);

  // Context bus "Send to": select the destination conversation kind.
  useEffect(() => {
    const onContextComposer = (event: Event) => {
      const kind = (event as CustomEvent<{ destination?: { kind?: string } }>).detail?.destination
        ?.kind;
      if (!kind) return;
      const target =
        conversations.find((entry) => entry.kind === kind) ??
        conversations.find((entry) => entry.kind === 'assistant') ??
        conversations[0];
      if (target) select(target);
    };
    window.addEventListener('dockflow:context-composer', onContextComposer);
    return () => window.removeEventListener('dockflow:context-composer', onContextComposer);
  }, [conversations, select]);

  const rename = async () => {
    if (!renameTarget) return;
    const title = renameValue.trim();
    setRenameTarget(null);
    if (!title || title === renameTarget.title) return;
    try {
      await client.agent.conversations.rename.mutate({ id: renameTarget.id, title });
      invalidateConversations();
    } catch (error) {
      toast.add({
        title: 'Rename failed',
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const remove = async (conversation: Conversation) => {
    setDeleteTarget(null);
    try {
      await client.agent.conversations.delete.mutate({ id: conversation.id });
      if (selectedId === conversation.id) {
        const next =
          conversations.find(
            (entry) => entry.id !== conversation.id && entry.kind === 'assistant',
          ) ??
          conversations.find((entry) => entry.id !== conversation.id) ??
          null;
        select(next);
      }
      invalidateConversations();
      getAgentHost().showUndoToast(t('dataLoss.conversationTrashed'), () => {
        fireAndForget(
          'restore agent conversation',
          client.agent.conversations.restore
            .mutate({ id: conversation.id })
            .then(() => invalidateConversations()),
        );
      });
    } catch (error) {
      toast.add({
        title: 'Delete failed',
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const restoreTrashed = async (conversation: Conversation) => {
    try {
      await client.agent.conversations.restore.mutate({ id: conversation.id });
      invalidateConversations();
      toast.add({ title: t('dataLoss.conversationRestored') });
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : t('dataLoss.restoreConversation'),
      });
    }
  };

  const deleteForever = async (conversation: Conversation) => {
    try {
      await client.agent.conversations.deleteForever.mutate({ id: conversation.id });
      invalidateConversations();
    } catch (error) {
      toast.add({
        title: error instanceof Error ? error.message : t('dataLoss.deleteForever'),
      });
    }
  };

  const exportConversation = async (conversation: Conversation) => {
    const title = conversationTitle(
      conversation,
      conversation.kind === 'assistant' ? 'Assistant' : t('newAgent'),
    );
    try {
      const messages = await client.chat.messages.list.query({
        conversationId: conversation.id,
      });
      downloadText(
        conversationMarkdown(
          title,
          messages.map((message) => ({ ...message, parts: message.parts ?? null })),
        ),
        conversationExportFilename(title),
        'text/markdown',
      );
      toast.add({ title: t('panelUx.exportedConversation', { title }) });
    } catch (error) {
      toast.add({
        title: t('panelUx.exportConversationFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const setArchived = async (conversation: Conversation, archived: boolean) => {
    try {
      await client.chat.conversations.setArchived.mutate({ id: conversation.id, archived });
      invalidateConversations();
      toast.add({
        title: archived ? t('panelUx.conversationArchived') : t('panelUx.conversationUnarchived'),
      });
    } catch (error) {
      toast.add({
        title: t('panelUx.archiveFailed'),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const requestDelete = (conversation: Conversation) => {
    if (confirmDestructiveEnabled()) setDeleteTarget(conversation);
    else void remove(conversation);
  };

  const refreshAll = () => {
    fireAndForget('refetch conversations', conversationsQuery.refetch());
    fireAndForget('refetch models', modelsQuery.refetch());
    fireAndForget('refetch agents', agentsQuery.refetch());
    fireAndForget('refetch assistant', assistantQuery.refetch());
  };

  const requestRename = (conversation: Conversation) => {
    setRenameTarget(conversation);
    setRenameValue(
      conversationTitle(
        conversation,
        conversation.kind === 'assistant' ? 'Assistant' : t('newAgent'),
      ),
    );
  };

  useAgentContributions({
    agents,
    conversations,
    selected,
    assistantConversation,
    assistantAvailable,
    signedIn: Boolean(session),
    model,
    modelTouched,
    setModel,
    gateway: modelsQuery.data,
    sidebarOpen,
    toggleSidebar,
    createConversation,
    select,
    requestRename,
    exportConversation,
    requestDelete,
    setArchived: (conversation, archived) => void setArchived(conversation, archived),
    refreshAll,
  });

  if (sessionPending)
    return <PanelLoading label={t('loadingAgent', { defaultValue: 'Loading agent…' })} />;
  if (!session || isUnauthorized(conversationsQuery.error)) return <SignInRequired />;

  const query = search.trim().toLowerCase();
  const matches = (conversation: Conversation) =>
    !query ||
    conversationTitle(conversation, t('newAgent')).toLowerCase().includes(query) ||
    (conversation.model ?? '').toLowerCase().includes(query) ||
    (conversation.agentId ?? '').toLowerCase().includes(query);
  const grouped = groupConversations(conversations.filter(matches));

  return (
    <div data-agent-panel className="flex h-full">
      {sidebarOpen ? (
        <ConversationSidebar
          agents={agents}
          assistantConversation={assistantConversation}
          assistantPending={assistantQuery.isPending}
          gatewayConversations={grouped.chats}
          agentConversations={grouped.agents}
          archivedConversations={grouped.archived}
          trashedConversations={(trashQuery.data ?? []) as Conversation[]}
          onRestoreTrashed={(conversation) => void restoreTrashed(conversation)}
          onDeleteForever={(conversation) => void deleteForever(conversation)}
          selectedId={selectedId}
          search={search}
          onSearchChange={setSearch}
          hasQuery={Boolean(query)}
          conversationsPending={conversationsQuery.isPending}
          conversationsEmpty={conversations.length === 0}
          conversationsError={conversationsQuery.isError}
          onRetryConversations={() => void conversationsQuery.refetch()}
          gateway={modelsQuery.data}
          gatewayPending={modelsQuery.isPending}
          width={sidebarWidth}
          onWidthChange={setSidebarWidth}
          onToggleSidebar={toggleSidebar}
          onRefresh={refreshAll}
          onSelect={select}
          onCreate={(kind, agent) => void createConversation(kind, agent)}
        />
      ) : null}

      <section data-agent-main className="flex min-w-0 flex-1 flex-col">
        {selected?.kind === 'agent' ? (
          <AgentView
            key={selected.id}
            conversation={selected}
            model={model}
            onModelChange={(next) => {
              modelTouched.current = true;
              setModel(next);
              saveMirror({ model: next });
            }}
            gateway={modelsQuery.data}
            system={system}
            temperature={temperature}
            onPersisted={invalidateConversations}
            onBranched={(branched) => {
              invalidateConversations();
              select(branched);
            }}
          />
        ) : selected?.kind === 'acp' ? (
          <AcpView
            key={selected.id}
            conversation={selected}
            agent={agents.find((agent) => agent.id === selected.agentId)}
            onPersisted={invalidateConversations}
          />
        ) : selected?.kind === 'assistant' ? (
          <AssistantView
            key={selected.id}
            conversation={selected}
            available={assistantAvailable}
            name={assistantQuery.data?.name ?? 'Assistant'}
            onPersisted={invalidateConversations}
          />
        ) : (
          <AgentEmptyState
            agents={agents}
            assistantConversation={assistantConversation}
            assistantAvailable={assistantAvailable}
            assistantPending={assistantQuery.isPending}
            sidebarOpen={sidebarOpen}
            gateway={modelsQuery.data}
            onCreate={(kind, agent) => void createConversation(kind, agent)}
            onSelect={select}
          />
        )}
      </section>

      <ConversationDialogs
        renameTarget={renameTarget}
        renameValue={renameValue}
        onRenameValueChange={setRenameValue}
        onRenameClose={() => setRenameTarget(null)}
        onRenameSubmit={() => void rename()}
        deleteTarget={deleteTarget}
        onDeleteClose={() => setDeleteTarget(null)}
        onDeleteConfirm={(conversation) => void remove(conversation)}
      />
    </div>
  );
}
