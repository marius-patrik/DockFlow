import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import {
  Bot,
  ChevronDown,
  MessageSquare,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  SquarePen,
} from '@dockflow/lib/components/AnimatedIcon';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@dockflow/lib/components/ui/dropdown-menu';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { ctxAttrs } from '@dockflow/lib/context-target';
import { beginPointerDrag } from '@dockflow/lib/drag/begin-pointer-drag';
import { useTranslation } from 'react-i18next';
import type { GatewayModels } from './agent-view';
import { type AcpAgent, type Conversation, conversationTitle } from './api';

function kindIcon(kind: Conversation['kind']) {
  if (kind === 'assistant') return <Sparkles className="size-4 shrink-0" />;
  if (kind === 'acp') return <Bot className="size-4 shrink-0" />;
  return <MessageSquare className="size-4 shrink-0" />;
}

export interface ConversationSidebarProps {
  agents: AcpAgent[];
  assistantConversation: Conversation | null;
  assistantPending: boolean;
  gatewayConversations: Conversation[];
  agentConversations: Conversation[];
  archivedConversations: Conversation[];
  trashedConversations: Conversation[];
  onRestoreTrashed: (conversation: Conversation) => void;
  onDeleteForever: (conversation: Conversation) => void;
  selectedId: number | null;
  search: string;
  onSearchChange: (search: string) => void;
  hasQuery: boolean;
  conversationsPending: boolean;
  conversationsEmpty: boolean;
  conversationsError: boolean;
  onRetryConversations: () => void;
  gateway: GatewayModels | undefined;
  gatewayPending: boolean;
  width: number;
  onWidthChange: (width: number) => void;
  onToggleSidebar: () => void;
  onRefresh: () => void;
  onSelect: (conversation: Conversation) => void;
  onCreate: (kind: Conversation['kind'], agent?: AcpAgent) => void;
}

/** Conversations sidebar: pinned Assistant, agents, agents, gateway status. */
export function ConversationSidebar(props: ConversationSidebarProps) {
  const { t } = useTranslation();
  const {
    agents,
    assistantConversation,
    assistantPending,
    gatewayConversations,
    agentConversations,
    archivedConversations,
    trashedConversations,
    onRestoreTrashed,
    onDeleteForever,
    selectedId,
    search,
    hasQuery,
    conversationsPending,
    conversationsEmpty,
    conversationsError,
    gateway,
    gatewayPending,
    width: sidebarWidth,
    onSelect: select,
    onCreate: createConversation,
    onToggleSidebar: toggleSidebar,
    onRefresh: refreshAll,
    onSearchChange: setSearch,
    onWidthChange: setSidebarWidth,
  } = props;

  const row = (conversation: Conversation) => {
    const title = conversationTitle(
      conversation,
      conversation.kind === 'assistant' ? 'Assistant' : t('newAgent'),
    );
    const subtitle =
      conversation.kind === 'agent'
        ? conversation.model
        : conversation.kind === 'acp'
          ? (agents.find((agent) => agent.id === conversation.agentId)?.label ??
            conversation.agentId)
          : null;
    return (
      <Button
        variant="row"
        size="sm"
        key={conversation.id}
        type="button"
        {...ctxAttrs('agent-conversation', { id: String(conversation.id), label: title })}
        onClick={() => select(conversation)}
        data-agent-row
        className={`flex w-full items-center gap-2 px-2 text-start hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
          selectedId === conversation.id
            ? 'bg-(--shell-accent) font-medium text-(--shell-accent-foreground)'
            : ''
        }`}
      >
        {kindIcon(conversation.kind)}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {subtitle ? (
          <span className="max-w-20 shrink-0 truncate text-caption text-(--shell-foreground)/50">
            {subtitle}
          </span>
        ) : null}
      </Button>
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
    <>
      <aside
        data-agent-sidebar
        className="flex shrink-0 flex-col text-(--shell-foreground)"
        style={sidebarWidth === 240 ? undefined : { width: sidebarWidth }}
      >
        <div className="flex shrink-0 flex-col gap-1.5 p-2 pb-1">
          <div className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate px-0.5 text-xs font-medium text-(--shell-foreground)/70">
              {t('conversations')}
            </span>
            <Tip content={t('newAgent')}>
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={() => void createConversation('agent')}
                aria-label={t('newAgent')}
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
                    aria-label={t('newAgentAgent')}
                  />
                }
              >
                <Plus className="size-3.5" />
                <ChevronDown className="size-3" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => void createConversation('agent')}>
                  <MessageSquare /> {t('newAgent')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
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
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <Tip content="Hide conversations sidebar">
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-6"
                onClick={toggleSidebar}
                aria-label="Hide conversations sidebar"
              >
                <PanelLeftClose className="size-3.5" />
              </Button>
            </Tip>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 start-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('searchAgents')}
              className="h-7 ps-7 text-xs"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-2">
          {/* Pinned Assistant */}
          <div className="px-1 pt-1">
            {assistantConversation ? (
              row(assistantConversation)
            ) : (
              <div
                className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-sm text-(--shell-foreground)/50"
                aria-disabled="true"
              >
                <Sparkles className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">Assistant</span>
                <span className="shrink-0 text-caption">
                  {assistantPending ? t('checking') : 'unavailable'}
                </span>
              </div>
            )}
            {/* The pinned row's "unavailable" tag is the single
                    instance of this note while the sidebar is open; the
                    empty state repeats it only when the sidebar is closed. */}
          </div>
          {conversationsPending && conversationsEmpty ? (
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
              {group(t('agent'), gatewayConversations)}
              {group(t('agents'), agentConversations)}
              {group(t('panelUx.archivedConversations'), archivedConversations)}
              {trashedConversations.length > 0 ? (
                <div className="flex flex-col gap-0.5">
                  <p className="px-2.5 pt-2 pb-0.5 text-xs font-medium text-(--shell-foreground)/70">
                    {t('dataLoss.trashedConversations')}
                  </p>
                  <div className="px-1">
                    {trashedConversations.map((conversation) => {
                      const title = conversationTitle(conversation, t('newAgent'));
                      return (
                        <div
                          key={conversation.id}
                          className="flex w-full items-center gap-1 px-2 text-(--shell-foreground)/70"
                        >
                          {kindIcon(conversation.kind)}
                          <span className="min-w-0 flex-1 truncate line-through">{title}</span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 shrink-0 px-1 text-xs"
                            aria-label={`${t('dataLoss.restoreConversation')} ${title}`}
                            onClick={() => onRestoreTrashed(conversation)}
                          >
                            {t('dataLoss.restoreConversation')}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 shrink-0 px-1 text-xs text-destructive"
                            aria-label={`${t('dataLoss.deleteForever')} ${title}`}
                            onClick={() => onDeleteForever(conversation)}
                          >
                            {t('dataLoss.deleteForever')}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              {gatewayConversations.length === 0 &&
              agentConversations.length === 0 &&
              archivedConversations.length === 0 ? (
                <p className="px-2.5 pt-2 text-xs text-(--shell-foreground)/50">
                  {hasQuery ? t('noMatches', { defaultValue: 'No matches' }) : t('noConversations')}
                </p>
              ) : null}
            </>
          )}
          {conversationsError ? (
            <div className="px-2.5 pt-2 text-xs text-destructive">
              {t('conversationsLoadFailed', {
                defaultValue: 'Could not load conversations from the server.',
              })}
              <Button
                size="sm"
                variant="outline"
                className="mt-1.5 h-6 text-xs"
                onClick={props.onRetryConversations}
              >
                {t('retry', { defaultValue: 'Retry' })}
              </Button>
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2 border-t border-border px-2.5 py-1.5 text-caption text-(--shell-foreground)/60">
          <span
            className={`size-2 shrink-0 rounded-full ${
              gateway?.gateway === 'up'
                ? 'bg-success'
                : gateway
                  ? 'bg-destructive'
                  : 'bg-muted-foreground/50'
            }`}
          />
          <span className="min-w-0 flex-1 truncate">
            {gatewayPending
              ? 'Checking gateway…'
              : gateway?.gateway === 'up'
                ? `Gateway up · ${gateway.models.length} model${gateway.models.length === 1 ? '' : 's'}`
                : t('gatewayDown')}
          </span>
          <Tip content="Refresh">
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6"
              onClick={refreshAll}
              aria-label="Refresh"
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </Tip>
        </div>
      </aside>
      <div
        className="w-1 shrink-0 cursor-col-resize touch-none hover:bg-(--shell-accent)"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const startX = event.clientX;
          const aside = event.currentTarget.previousElementSibling as HTMLElement | null;
          const startWidth = aside?.clientWidth ?? sidebarWidth;
          const widthAt = (clientX: number) =>
            Math.min(420, Math.max(180, startWidth + clientX - startX));
          beginPointerDrag(event.currentTarget, event.pointerId, {
            onMove: (clientX) => {
              if (aside) aside.style.width = `${widthAt(clientX)}px`;
            },
            onEnd: (clientX) => {
              const next = widthAt(clientX);
              if (aside) aside.style.width = '';
              setSidebarWidth(next);
              writeScopedMirror('dockflow-chat-sidebar-width', String(next));
            },
            onCancel: () => {
              if (aside) aside.style.width = '';
            },
          });
        }}
      />
    </>
  );
}
