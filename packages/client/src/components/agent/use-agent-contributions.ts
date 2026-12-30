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
import { runOmnibarSubmitBridge } from '@/lib/run-omnibar-submit-bridge';
import { useContextActions } from '@/lib/use-context-actions';
import { useOmnibarContribution } from '@/lib/use-omnibar-contribution';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import type { GatewayModels } from './agent-view';
import type { AcpAgent, Conversation } from './api';
import { conversationTitle } from './conversation-title';
import { saveMirror } from './save-mirror';

export interface AgentContributionsParams {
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
 * Omnibar, global-toolbar and context-menu contributions for the agent
 * panel (ADR-0026): tools live in the titlebar, not in a panel header.
 */
export function useAgentContributions(params: AgentContributionsParams) {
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
    id: `agent.new-agent.${agent.id}`,
    label: agent.label,
    icon: Bot,
    onSelect: () => void createConversation('acp', agent),
  }));

  // Omnibar: multiline message input for the selected conversation; submit
  // bridges to the active view's composer (agent/acp/assistant). Empty-query
  // suggestions switch conversations; typing never opens the dropdown.
  useOmnibarContribution('agent', {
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
          ? (agents.find((agent) => agent.id === selected.agentId)?.label ?? t('agent'))
          : t('agent'),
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
      if (value.trim()) runOmnibarSubmitBridge('agent', value);
    },
    suggestions: (query) =>
      query.trim()
        ? []
        : conversations.slice(0, 8).map((conversation) => ({
            id: `conversation:${conversation.id}`,
            label: conversationTitle(
              conversation,
              conversation.kind === 'assistant' ? 'Assistant' : t('newAgent'),
            ),
            description:
              conversation.kind === 'agent' ? (conversation.model ?? undefined) : conversation.kind,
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

  useToolbarContributions('agent', {
    menus: {
      panel: {
        label: t('agent'),
        items: [
          {
            id: 'agent.new',
            label: t('newAgent'),
            icon: SquarePen,
            disabled: !session,
            onSelect: () => void createConversation('agent'),
          },
          {
            id: 'agent.new-agent',
            label: t('newAgentAgent'),
            icon: Bot,
            disabled: !session || agents.length === 0,
            submenu:
              agentSubmenu.length > 0
                ? agentSubmenu
                : [{ id: 'agent.new-agent.none', label: 'No agents', disabled: true }],
          },
          {
            id: 'agent.open-assistant',
            label: 'Assistant',
            icon: Sparkles,
            disabled: !assistantConversation,
            checked: selected?.kind === 'assistant',
            onSelect: () => assistantConversation && select(assistantConversation),
          },
          {
            id: 'agent.model',
            label: `${t('model')}: ${model || 'Server default'}`,
            icon: MessageSquare,
            separatorBefore: true,
            submenu: [
              {
                id: 'agent.model.default',
                label: 'Server default',
                checked: model === '',
                onSelect: () => {
                  modelTouched.current = true;
                  setModel('');
                  saveMirror({ model: '' });
                },
              },
              ...(gateway?.models ?? []).map((entry) => ({
                id: `agent.model.${entry}`,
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
            id: 'agent.rename',
            label: `${t('rename')}…`,
            icon: SquarePen,
            separatorBefore: true,
            disabled: !selected || selected.kind === 'assistant',
            onSelect: () => selected && requestRename(selected),
          },
          {
            id: 'agent.export',
            label: t('panelUx.exportConversation'),
            icon: Download,
            disabled: !selected,
            onSelect: () => selected && void exportConversation(selected),
          },
          {
            id: 'agent.archive',
            label: selected?.archivedAt
              ? t('panelUx.unarchiveConversation')
              : t('panelUx.archiveConversation'),
            icon: selected?.archivedAt ? ArchiveRestore : Archive,
            disabled: !selected || selected.kind === 'assistant',
            onSelect: () => selected && setArchived(selected, !selected.archivedAt),
          },
          {
            id: 'agent.delete',
            label: t('panelUx.deleteConversation'),
            icon: Trash2,
            destructive: true,
            disabled: !selected || selected.kind === 'assistant',
            onSelect: () => selected && requestDelete(selected),
          },
          {
            id: 'agent.refresh',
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
        id: 'agent.toggle-sidebar',
        label: sidebarOpen ? 'Hide conversations sidebar' : 'Show conversations sidebar',
        icon: sidebarOpen ? PanelLeftClose : PanelLeftOpen,
        onSelect: toggleSidebar,
      },
      {
        id: 'agent.new',
        label: t('newAgent'),
        icon: SquarePen,
        disabled: !session,
        onSelect: () => void createConversation('agent'),
      },
    ],
    context: [
      {
        id: 'agent.new',
        label: t('newAgent'),
        icon: SquarePen,
        disabled: !session,
        onSelect: () => void createConversation('agent'),
      },
      {
        id: 'agent.new-agent',
        label: t('newAgentAgent'),
        icon: Bot,
        disabled: !session || agents.length === 0,
        submenu: agentSubmenu,
      },
      {
        id: 'agent.refresh',
        label: 'Refresh',
        icon: RefreshCw,
        disabled: !session,
        onSelect: refreshAll,
      },
    ],
    status: [
      {
        id: 'agent.status',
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

  useContextActions(['agent-conversation'], (target) => {
    const conversation = conversations.find((entry) => String(entry.id) === target.payload.id);
    if (!conversation) return null;
    return [
      { id: 'agent.open', label: 'Open', onSelect: () => select(conversation) },
      {
        id: 'agent.export',
        label: t('panelUx.exportConversation'),
        icon: Download,
        onSelect: () => void exportConversation(conversation),
      },
      ...(conversation.kind !== 'assistant'
        ? [
            {
              id: 'agent.rename',
              label: `${t('rename')}…`,
              icon: SquarePen,
              onSelect: () => requestRename(conversation),
            },
            {
              id: 'agent.archive',
              label: conversation.archivedAt
                ? t('panelUx.unarchiveConversation')
                : t('panelUx.archiveConversation'),
              icon: conversation.archivedAt ? ArchiveRestore : Archive,
              onSelect: () => setArchived(conversation, !conversation.archivedAt),
            },
            {
              id: 'agent.delete',
              label: t('panelUx.deleteConversation'),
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
