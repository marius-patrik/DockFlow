import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bot,
  Bot as BotAnimated,
  ChevronDown,
  MessageSquare,
  MessageSquare as MessageSquareAnimated,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sparkles as SparklesAnimated,
  SquarePen,
} from '@/components/AnimatedIcon';
import { AcpView } from '@/components/chat/acp-view';
import {
  type AcpAgent,
  type Conversation,
  conversationTitle,
  loadMirror,
  saveMirror,
} from '@/components/chat/api';
import { ChatView, GatewayAlert } from '@/components/chat/chat-view';
import { PercyView } from '@/components/chat/percy-view';
import { isUnauthorized, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { ctxAttrs, useContextActions } from '@/lib/context-target';
import { runOmnibarSubmitBridge, useOmnibarContribution } from '@/lib/omnibar';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

/**
 * Chat panel: model chats (LiteLLM gateway via /api/chat), ACP coding
 * agents, and the pinned Percy conversation. Conversation sidebar mirrors
 * the Database panel's shell-surface sidebar; tools live in the titlebar
 * via toolbar contributions, the model/agent picker in the composer.
 */

function kindIcon(kind: Conversation['kind']) {
  if (kind === 'percy') return <Sparkles className="size-4 shrink-0" />;
  if (kind === 'acp') return <Bot className="size-4 shrink-0" />;
  return <MessageSquare className="size-4 shrink-0" />;
}

export function ChatPanel() {
  const { t } = useTranslation();
  const { data: session, isPending: sessionPending } = useSession();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const queryClient = useQueryClient();

  const defaultModelSetting = useSetting<unknown>('chat.defaultModel');
  const systemSetting = useSetting<unknown>('chat.systemPrompt');
  const temperatureSetting = useSetting<unknown>('chat.temperature');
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
    () => localStorage.getItem('dockflow-chat-sidebar') !== 'closed',
  );
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const stored = Number(localStorage.getItem('dockflow-chat-sidebar-width'));
    return stored >= 180 && stored <= 420 ? stored : 240;
  });
  const toggleSidebar = () =>
    setSidebarOpen((open) => {
      localStorage.setItem('dockflow-chat-sidebar', open ? 'closed' : 'open');
      return !open;
    });

  const enabled = Boolean(session);
  const conversationsQuery = useQuery({
    ...trpc.chat.conversations.list.queryOptions(),
    enabled,
    placeholderData: mirror.conversations.length > 0 ? mirror.conversations : undefined,
  });
  const modelsQuery = useQuery({ ...trpc.chat.models.queryOptions(), enabled });
  const agentsQuery = useQuery({ ...trpc.acp.agents.queryOptions(), enabled });
  const percyQuery = useQuery({ ...trpc.percy.status.queryOptions(), enabled });

  const conversations = useMemo(
    () => (conversationsQuery.data ?? mirror.conversations) as Conversation[],
    [conversationsQuery.data, mirror.conversations],
  );
  const agents = (agentsQuery.data ?? []) as AcpAgent[];
  const percyAvailable = percyQuery.data?.available ?? false;
  const percyConversation = conversations.find((entry) => entry.kind === 'percy') ?? null;
  const selected = conversations.find((entry) => entry.id === selectedId) ?? null;

  useEffect(() => {
    if (conversationsQuery.data) {
      saveMirror({ conversations: conversationsQuery.data as Conversation[] });
    }
  }, [conversationsQuery.data]);

  const invalidateConversations = useCallback(
    () => void queryClient.invalidateQueries(trpc.chat.conversations.list.queryFilter()),
    [queryClient, trpc],
  );

  const select = useCallback((conversation: Conversation | null) => {
    setSelectedId(conversation?.id ?? null);
    saveMirror({ selectedId: conversation?.id ?? null });
    if (conversation?.model) {
      modelTouched.current = true;
      setModel(conversation.model);
      saveMirror({ model: conversation.model });
    }
  }, []);

  // Keep the selection valid once the server list lands: Percy first,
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
      conversations.find((entry) => entry.kind === 'percy') ?? conversations[0] ?? null;
    if (fallback) select(fallback);
    else if (selectedId !== null) setSelectedId(null);
  }, [conversationsQuery.data, conversations, selectedId, select]);

  const createConversation = async (
    kind: Conversation['kind'],
    agent?: AcpAgent,
  ): Promise<Conversation | null> => {
    try {
      const created = (await client.chat.conversations.create.mutate({
        kind,
        // Chat titles auto-generate from the first message when empty.
        title: kind === 'percy' ? 'Percy' : kind === 'acp' ? (agent?.label ?? 'Agent') : undefined,
        model: kind === 'chat' && model ? model : null,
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

  // Pinned Percy conversation: created on first open when the bridge is
  // available for this account.
  const percyCreateAttempted = useRef(false);
  useEffect(() => {
    if (!percyAvailable || !conversationsQuery.data || percyConversation) return;
    if (percyCreateAttempted.current) return;
    percyCreateAttempted.current = true;
    void (async () => {
      try {
        await client.chat.conversations.create.mutate({ kind: 'percy', title: 'Percy' });
        invalidateConversations();
      } catch {
        // Sidebar keeps showing the unavailable note; next open retries.
        percyCreateAttempted.current = false;
      }
    })();
  }, [percyAvailable, conversationsQuery.data, percyConversation, client, invalidateConversations]);

  // Context bus "Send to": select the destination conversation kind.
  useEffect(() => {
    const onContextComposer = (event: Event) => {
      const kind = (event as CustomEvent<{ destination?: { kind?: string } }>).detail?.destination
        ?.kind;
      if (!kind) return;
      const target =
        conversations.find((entry) => entry.kind === kind) ??
        conversations.find((entry) => entry.kind === 'percy') ??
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
      await client.chat.conversations.rename.mutate({ id: renameTarget.id, title });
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
      await client.chat.conversations.delete.mutate({ id: conversation.id });
      if (selectedId === conversation.id) {
        const next =
          conversations.find((entry) => entry.id !== conversation.id && entry.kind === 'percy') ??
          conversations.find((entry) => entry.id !== conversation.id) ??
          null;
        select(next);
      }
      invalidateConversations();
      toast.add({ title: 'Conversation deleted' });
    } catch (error) {
      toast.add({
        title: 'Delete failed',
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const requestDelete = (conversation: Conversation) => {
    if (confirmDestructiveEnabled()) setDeleteTarget(conversation);
    else void remove(conversation);
  };

  const refreshAll = () => {
    void conversationsQuery.refetch();
    void modelsQuery.refetch();
    void agentsQuery.refetch();
    void percyQuery.refetch();
  };

  const agentSubmenu = agents.map((agent) => ({
    id: `chat.new-agent.${agent.id}`,
    label: agent.label,
    icon: Bot,
    onSelect: () => void createConversation('acp', agent),
  }));

  // Omnibar: multiline message input for the selected conversation; submit
  // bridges to the active view's composer (chat/acp/percy). Empty-query
  // suggestions switch conversations; typing never opens the dropdown.
  useOmnibarContribution('chat', {
    placeholder:
      selected?.kind === 'percy'
        ? 'Message Percy…'
        : selected
          ? t('messagePlaceholder')
          : 'Pick a conversation…',
    modeLabel:
      selected?.kind === 'percy'
        ? 'Percy'
        : selected?.kind === 'acp'
          ? (agents.find((agent) => agent.id === selected.agentId)?.label ?? t('chat'))
          : t('chat'),
    icon:
      selected?.kind === 'percy'
        ? SparklesAnimated
        : selected?.kind === 'acp'
          ? BotAnimated
          : MessageSquareAnimated,
    multiline: true,
    clearOnSubmit: true,
    disabled: !session || !selected,
    submitLabel: t('omnibar.send', { defaultValue: 'Send' }),
    onSubmit: (value) => {
      if (value.trim()) runOmnibarSubmitBridge('chat', value);
    },
    suggestions: (query) =>
      query.trim()
        ? []
        : conversations.slice(0, 8).map((conversation) => ({
            id: `conversation:${conversation.id}`,
            label: conversationTitle(
              conversation,
              conversation.kind === 'percy' ? 'Percy' : t('newChat'),
            ),
            description:
              conversation.kind === 'chat' ? (conversation.model ?? undefined) : conversation.kind,
            icon:
              conversation.kind === 'percy'
                ? SparklesAnimated
                : conversation.kind === 'acp'
                  ? BotAnimated
                  : MessageSquareAnimated,
            group: t('conversations'),
            onSelect: () => select(conversation),
          })),
  });

  useToolbarContributions('chat', {
    menus: {
      panel: {
        label: t('chat'),
        items: [
          {
            id: 'chat.new',
            label: t('newChat'),
            icon: SquarePen,
            disabled: !session,
            onSelect: () => void createConversation('chat'),
          },
          {
            id: 'chat.new-agent',
            label: t('newAgentChat'),
            icon: Bot,
            disabled: !session || agents.length === 0,
            submenu:
              agentSubmenu.length > 0
                ? agentSubmenu
                : [{ id: 'chat.new-agent.none', label: 'No agents', disabled: true }],
          },
          {
            id: 'chat.open-percy',
            label: 'Percy',
            icon: Sparkles,
            disabled: !percyConversation,
            checked: selected?.kind === 'percy',
            onSelect: () => percyConversation && select(percyConversation),
          },
          {
            id: 'chat.model',
            label: `${t('model')}: ${model || 'Server default'}`,
            icon: MessageSquare,
            separatorBefore: true,
            submenu: [
              {
                id: 'chat.model.default',
                label: 'Server default',
                checked: model === '',
                onSelect: () => {
                  modelTouched.current = true;
                  setModel('');
                  saveMirror({ model: '' });
                },
              },
              ...(modelsQuery.data?.models ?? []).map((entry) => ({
                id: `chat.model.${entry}`,
                label: entry,
                checked: model === entry,
                onSelect: () => {
                  modelTouched.current = true;
                  setModel(entry);
                  saveMirror({ model: entry });
                },
              })),
            ],
          },
          {
            id: 'chat.rename',
            label: `${t('rename')}…`,
            icon: SquarePen,
            separatorBefore: true,
            disabled: !selected || selected.kind === 'percy',
            onSelect: () => {
              if (!selected) return;
              setRenameTarget(selected);
              setRenameValue(conversationTitle(selected, t('newChat')));
            },
          },
          {
            id: 'chat.delete',
            label: t('delete'),
            icon: Trash2,
            destructive: true,
            disabled: !selected || selected.kind === 'percy',
            onSelect: () => selected && requestDelete(selected),
          },
          {
            id: 'chat.refresh',
            label: 'Refresh',
            icon: RefreshCw,
            separatorBefore: true,
            disabled: !session,
            onSelect: refreshAll,
          },
        ],
      },
    },
    actions: [
      {
        id: 'chat.toggle-sidebar',
        label: sidebarOpen ? 'Hide conversations sidebar' : 'Show conversations sidebar',
        icon: sidebarOpen ? PanelLeftClose : PanelLeftOpen,
        onSelect: toggleSidebar,
      },
      {
        id: 'chat.new',
        label: t('newChat'),
        icon: SquarePen,
        disabled: !session,
        onSelect: () => void createConversation('chat'),
      },
    ],
    context: [
      {
        id: 'chat.new',
        label: t('newChat'),
        icon: SquarePen,
        disabled: !session,
        onSelect: () => void createConversation('chat'),
      },
      {
        id: 'chat.new-agent',
        label: t('newAgentChat'),
        icon: Bot,
        disabled: !session || agents.length === 0,
        submenu: agentSubmenu,
      },
      {
        id: 'chat.refresh',
        label: 'Refresh',
        icon: RefreshCw,
        disabled: !session,
        onSelect: refreshAll,
      },
    ],
    status: [
      {
        id: 'chat.status',
        label:
          selected?.kind === 'percy'
            ? percyAvailable
              ? 'Percy · bridge'
              : 'Percy · unavailable'
            : selected?.kind === 'acp'
              ? `${agents.find((agent) => agent.id === selected.agentId)?.label ?? selected.agentId ?? 'Agent'} · ACP`
              : modelsQuery.data
                ? `Gateway ${modelsQuery.data.gateway} · ${model || 'server default model'}`
                : 'Chat',
        icon:
          selected?.kind === 'percy' ? Sparkles : selected?.kind === 'acp' ? Bot : MessageSquare,
      },
    ],
  });

  useContextActions(['chat-conversation'], (target) => {
    const conversation = conversations.find((entry) => String(entry.id) === target.payload.id);
    if (!conversation) return null;
    const title = conversationTitle(
      conversation,
      conversation.kind === 'percy' ? 'Percy' : t('newChat'),
    );
    return [
      { id: 'chat.open', label: 'Open', onSelect: () => select(conversation) },
      ...(conversation.kind !== 'percy'
        ? [
            {
              id: 'chat.rename',
              label: `${t('rename')}…`,
              icon: SquarePen,
              onSelect: () => {
                setRenameTarget(conversation);
                setRenameValue(title);
              },
            },
            {
              id: 'chat.delete',
              label: t('delete'),
              icon: Trash2,
              destructive: true,
              separatorBefore: true,
              onSelect: () => requestDelete(conversation),
            },
          ]
        : []),
    ];
  });

  if (sessionPending)
    return <PanelLoading label={t('loadingChat', { defaultValue: 'Loading chat…' })} />;
  if (!session || isUnauthorized(conversationsQuery.error)) return <SignInRequired />;

  const query = search.trim().toLowerCase();
  const matches = (conversation: Conversation) =>
    !query ||
    conversationTitle(conversation, t('newChat')).toLowerCase().includes(query) ||
    (conversation.model ?? '').toLowerCase().includes(query) ||
    (conversation.agentId ?? '').toLowerCase().includes(query);
  const chatConversations = conversations.filter(
    (entry) => entry.kind === 'chat' && matches(entry),
  );
  const agentConversations = conversations.filter(
    (entry) => entry.kind === 'acp' && matches(entry),
  );

  const row = (conversation: Conversation) => {
    const title = conversationTitle(
      conversation,
      conversation.kind === 'percy' ? 'Percy' : t('newChat'),
    );
    const subtitle =
      conversation.kind === 'chat'
        ? conversation.model
        : conversation.kind === 'acp'
          ? (agents.find((agent) => agent.id === conversation.agentId)?.label ??
            conversation.agentId)
          : null;
    return (
      <button
        key={conversation.id}
        type="button"
        {...ctxAttrs('chat-conversation', { id: String(conversation.id), label: title })}
        onClick={() => select(conversation)}
        data-chat-row
        className={`flex w-full items-center gap-2 px-2 text-left hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
          selectedId === conversation.id
            ? 'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)'
            : ''
        }`}
      >
        {kindIcon(conversation.kind)}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {subtitle ? (
          <span className="max-w-20 shrink-0 truncate text-[11px] text-(--shell-foreground)/50">
            {subtitle}
          </span>
        ) : null}
      </button>
    );
  };

  const group = (label: string, entries: Conversation[]) =>
    entries.length > 0 ? (
      <div className="flex flex-col gap-0.5">
        <p className="px-2.5 pt-2 pb-0.5 text-xs font-medium text-(--shell-foreground)/70">
          {label}
        </p>
        <div className="px-1">{entries.map(row)}</div>
      </div>
    ) : null;

  return (
    <div data-chat-panel className="flex h-full">
      {sidebarOpen ? (
        <>
          <aside
            data-chat-sidebar
            className="flex shrink-0 flex-col text-(--shell-foreground)"
            style={sidebarWidth === 240 ? undefined : { width: sidebarWidth }}
          >
            <div className="flex shrink-0 flex-col gap-1.5 p-2 pb-1">
              <div className="flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate px-0.5 text-xs font-medium text-(--shell-foreground)/70">
                  {t('conversations')}
                </span>
                <Tip content={t('newChat')}>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="size-6"
                    onClick={() => void createConversation('chat')}
                  >
                    <SquarePen className="size-3.5" />
                  </Button>
                </Tip>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="size-6"
                        aria-label={t('newAgentChat')}
                      />
                    }
                  >
                    <Plus className="size-3.5" />
                    <ChevronDown className="size-3" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => void createConversation('chat')}>
                      <MessageSquare /> {t('newChat')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>{t('agents')}</DropdownMenuLabel>
                    {agents.map((agent) => (
                      <DropdownMenuItem
                        key={agent.id}
                        onClick={() => void createConversation('acp', agent)}
                      >
                        <Bot /> {agent.label}
                      </DropdownMenuItem>
                    ))}
                    {agents.length === 0 ? (
                      <DropdownMenuItem disabled>No agents available</DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Tip content="Hide conversations sidebar">
                  <Button size="icon-sm" variant="ghost" className="size-6" onClick={toggleSidebar}>
                    <PanelLeftClose className="size-3.5" />
                  </Button>
                </Tip>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('searchChats')}
                  className="h-7 pl-7 text-xs"
                />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-2">
              {/* Pinned Percy */}
              <div className="px-1 pt-1">
                {percyConversation ? (
                  row(percyConversation)
                ) : (
                  <div
                    className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-sm text-(--shell-foreground)/50"
                    aria-disabled="true"
                  >
                    <Sparkles className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">Percy</span>
                    <span className="shrink-0 text-[11px]">
                      {percyQuery.isPending ? t('checking') : 'unavailable'}
                    </span>
                  </div>
                )}
                {/* The pinned row's "unavailable" tag is the single
                    instance of this note while the sidebar is open; the
                    empty state repeats it only when the sidebar is closed. */}
              </div>
              {conversationsQuery.isPending && conversations.length === 0 ? (
                <div
                  role="status"
                  aria-label={t('loadingConversations', { defaultValue: 'Loading conversations…' })}
                  className="flex flex-col gap-2 p-2"
                >
                  <Skeleton className="h-8" />
                  <Skeleton className="h-8" />
                  <Skeleton className="h-8 w-2/3" />
                </div>
              ) : (
                <>
                  {group(t('chats'), chatConversations)}
                  {group(t('agents'), agentConversations)}
                  {chatConversations.length === 0 && agentConversations.length === 0 ? (
                    <p className="px-2.5 pt-2 text-xs text-(--shell-foreground)/50">
                      {query
                        ? t('noMatches', { defaultValue: 'No matches' })
                        : t('noConversations')}
                    </p>
                  ) : null}
                </>
              )}
              {conversationsQuery.isError ? (
                <div className="px-2.5 pt-2 text-xs text-destructive">
                  {t('conversationsLoadFailed', {
                    defaultValue: 'Could not load conversations from the server.',
                  })}
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-1.5 h-6 text-xs"
                    onClick={() => void conversationsQuery.refetch()}
                  >
                    {t('retry', { defaultValue: 'Retry' })}
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2 border-t border-border px-2.5 py-1.5 text-[11px] text-(--shell-foreground)/60">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  modelsQuery.data?.gateway === 'up'
                    ? 'bg-success'
                    : modelsQuery.data
                      ? 'bg-destructive'
                      : 'bg-muted-foreground/50'
                }`}
              />
              <span className="min-w-0 flex-1 truncate">
                {modelsQuery.isPending
                  ? 'Checking gateway…'
                  : modelsQuery.data?.gateway === 'up'
                    ? `Gateway up · ${modelsQuery.data.models.length} model${modelsQuery.data.models.length === 1 ? '' : 's'}`
                    : t('gatewayDown')}
              </span>
              <Tip content="Refresh">
                <Button size="icon-sm" variant="ghost" className="size-6" onClick={refreshAll}>
                  <RefreshCw className="size-3.5" />
                </Button>
              </Tip>
            </div>
          </aside>
          <div
            className="w-1 shrink-0 cursor-col-resize touch-none hover:bg-(--shell-accent)"
            onPointerDown={(event) => {
              const startX = event.clientX;
              const startWidth =
                event.currentTarget.previousElementSibling?.clientWidth ?? sidebarWidth;
              const move = (moveEvent: PointerEvent) => {
                const next = Math.min(420, Math.max(180, startWidth + moveEvent.clientX - startX));
                setSidebarWidth(next);
                localStorage.setItem('dockflow-chat-sidebar-width', String(next));
              };
              const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
              };
              window.addEventListener('pointermove', move);
              window.addEventListener('pointerup', up);
            }}
          />
        </>
      ) : null}

      <section data-chat-main className="flex min-w-0 flex-1 flex-col">
        {selected?.kind === 'chat' ? (
          <ChatView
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
          />
        ) : selected?.kind === 'acp' ? (
          <AcpView
            key={selected.id}
            conversation={selected}
            agent={agents.find((agent) => agent.id === selected.agentId)}
            onPersisted={invalidateConversations}
          />
        ) : selected?.kind === 'percy' ? (
          <PercyView
            key={selected.id}
            conversation={selected}
            available={percyAvailable}
            onPersisted={invalidateConversations}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
              <GatewayAlert gateway={modelsQuery.data} />
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MessageSquare />
                  </EmptyMedia>
                  <EmptyTitle>{t('chat')}</EmptyTitle>
                  <EmptyDescription>
                    Model chats through the gateway, ACP coding agents in the project root, and
                    Percy — pick where to start.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button size="sm" onClick={() => void createConversation('chat')}>
                      <SquarePen /> {t('newChat')}
                    </Button>
                    {agents.map((agent) => (
                      <Button
                        key={agent.id}
                        size="sm"
                        variant="outline"
                        onClick={() => void createConversation('acp', agent)}
                      >
                        <Bot /> {agent.label}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!percyConversation}
                      onClick={() => percyConversation && select(percyConversation)}
                    >
                      <Sparkles /> Percy
                    </Button>
                  </div>
                  {!sidebarOpen && !percyAvailable && !percyQuery.isPending ? (
                    <p className="text-xs text-muted-foreground">{t('percyUnavailable')}</p>
                  ) : null}
                </EmptyContent>
              </Empty>
            </div>
          </div>
        )}
      </section>

      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void rename();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t('rename')} conversation</DialogTitle>
              <DialogDescription>Shown in the conversations sidebar.</DialogDescription>
            </DialogHeader>
            <Input
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              className="mt-3"
              autoFocus
              maxLength={200}
            />
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!renameValue.trim()}>
                {t('rename')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteTarget ? conversationTitle(deleteTarget, t('newChat')) : ''}” and its messages
              will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) void remove(deleteTarget);
              }}
            >
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
