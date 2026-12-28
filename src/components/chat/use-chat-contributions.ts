import { Archive, ArchiveRestore, Download, Trash2 } from 'lucide-react';
import type { MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bot,
  Bot as BotAnimated,
  MessageSquare,
  MessageSquare as MessageSquareAnimated,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Sparkles,
  Sparkles as SparklesAnimated,
  SquarePen,
} from '@/components/AnimatedIcon';
import { useContextActions } from '@/lib/context-target';
import { runOmnibarSubmitBridge, useOmnibarContribution } from '@/lib/omnibar';
import { useToolbarContributions } from '@/lib/toolbar';
import { type AcpAgent, type Conversation, conversationTitle, saveMirror } from './api';
import type { GatewayModels } from './chat-view';

export interface ChatContributionsParams {
  agents: AcpAgent[];
  conversations: Conversation[];
  selected: Conversation | null;
  assistantConversation: Conversation | null;
  assistantAvailable: boolean;
  signedIn: boolean;
  model: string;
  modelTouched: MutableRefObject<boolean>;
  setModel: (model: string) => void;
  gateway: GatewayModels | undefined;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  createConversation: (
    kind: Conversation['kind'],
    agent?: AcpAgent,
  ) => Promise<Conversation | null>;
  select: (conversation: Conversation | null) => void;
  requestRename: (conversation: Conversation) => void;
  exportConversation: (conversation: Conversation) => Promise<void>;
  requestDelete: (conversation: Conversation) => void;
  setArchived: (conversation: Conversation, archived: boolean) => void;
  refreshAll: () => void;
}

/**
 * Omnibar, global-toolbar and context-menu contributions for the chat
 * panel (ADR-0026): tools live in the titlebar, not in a panel header.
 */
export function useChatContributions(params: ChatContributionsParams) {
  const { t } = useTranslation();
  const {
    agents,
    conversations,
    selected,
    assistantConversation,
    assistantAvailable,
    signedIn: session,
    model,
    modelTouched,
    setModel,
    gateway,
    sidebarOpen,
    toggleSidebar,
    createConversation,
    select,
    requestRename,
    exportConversation,
    requestDelete,
    setArchived,
    refreshAll,
  } = params;

  const agentSubmenu = agents.map((agent) => ({
    id: `chat.new-agent.${agent.id}`,
    label: agent.label,
    icon: Bot,
    onSelect: () => void createConversation('acp', agent),
  }));

  // Omnibar: multiline message input for the selected conversation; submit
  // bridges to the active view's composer (chat/acp/assistant). Empty-query
  // suggestions switch conversations; typing never opens the dropdown.
  useOmnibarContribution('chat', {
    placeholder:
      selected?.kind === 'assistant'
        ? 'Message Assistant…'
        : selected
          ? t('messagePlaceholder')
          : 'Pick a conversation…',
    modeLabel:
      selected?.kind === 'assistant'
        ? 'Assistant'
        : selected?.kind === 'acp'
          ? (agents.find((agent) => agent.id === selected.agentId)?.label ?? t('chat'))
          : t('chat'),
    icon:
      selected?.kind === 'assistant'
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
              conversation.kind === 'assistant' ? 'Assistant' : t('newChat'),
            ),
            description:
              conversation.kind === 'chat' ? (conversation.model ?? undefined) : conversation.kind,
            icon:
              conversation.kind === 'assistant'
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
            id: 'chat.open-assistant',
            label: 'Assistant',
            icon: Sparkles,
            disabled: !assistantConversation,
            checked: selected?.kind === 'assistant',
            onSelect: () => assistantConversation && select(assistantConversation),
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
              ...(gateway?.models ?? []).map((entry) => ({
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
            disabled: !selected || selected.kind === 'assistant',
            onSelect: () => selected && requestRename(selected),
          },
          {
            id: 'chat.export',
            label: t('panelUx.exportConversation'),
            icon: Download,
            disabled: !selected,
            onSelect: () => selected && void exportConversation(selected),
          },
          {
            id: 'chat.archive',
            label: selected?.archivedAt
              ? t('panelUx.unarchiveConversation')
              : t('panelUx.archiveConversation'),
            icon: selected?.archivedAt ? ArchiveRestore : Archive,
            disabled: !selected || selected.kind === 'assistant',
            onSelect: () => selected && setArchived(selected, !selected.archivedAt),
          },
          {
            id: 'chat.delete',
            label: t('delete'),
            icon: Trash2,
            destructive: true,
            disabled: !selected || selected.kind === 'assistant',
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
          selected?.kind === 'assistant'
            ? assistantAvailable
              ? 'Assistant · bridge'
              : 'Assistant · unavailable'
            : selected?.kind === 'acp'
              ? `${agents.find((agent) => agent.id === selected.agentId)?.label ?? selected.agentId ?? 'Agent'} · ACP`
              : gateway
                ? `Gateway ${gateway.gateway} · ${model || 'server default model'}`
                : 'Agent',
        icon:
          selected?.kind === 'assistant'
            ? Sparkles
            : selected?.kind === 'acp'
              ? Bot
              : MessageSquare,
      },
    ],
  });

  useContextActions(['chat-conversation'], (target) => {
    const conversation = conversations.find((entry) => String(entry.id) === target.payload.id);
    if (!conversation) return null;
    return [
      { id: 'chat.open', label: 'Open', onSelect: () => select(conversation) },
      {
        id: 'chat.export',
        label: t('panelUx.exportConversation'),
        icon: Download,
        onSelect: () => void exportConversation(conversation),
      },
      ...(conversation.kind !== 'assistant'
        ? [
            {
              id: 'chat.rename',
              label: `${t('rename')}…`,
              icon: SquarePen,
              onSelect: () => requestRename(conversation),
            },
            {
              id: 'chat.archive',
              label: conversation.archivedAt
                ? t('panelUx.unarchiveConversation')
                : t('panelUx.archiveConversation'),
              icon: conversation.archivedAt ? ArchiveRestore : Archive,
              onSelect: () => setArchived(conversation, !conversation.archivedAt),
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
}
