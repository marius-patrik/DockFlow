import { useChat } from '@ai-sdk/react';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { MessageSquare, SquarePen, X } from '@dockflow/lib/components/AnimatedIcon';
import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@dockflow/lib/components/ui/empty';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { useContextBus } from '@/lib/context-bus';
import { openPanel } from '@/lib/layout/panels';
import { backgroundNotificationSettings } from '@/lib/notification-preferences/notification-gate';
import { quoteMessage } from '@/lib/panel-ux/quote-message';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { uuidv7 } from '@/lib/uuidv7';
import { useAppStore } from '@/store/app-store';
} from '@dockflow/lib/components/ui/select';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { backgroundNotificationSettings } from '@dockflow/lib/notification-preferences/notification-gate';
import { quoteMessage } from '@dockflow/lib/panel-ux/quote-message';
import { endpointCredentials, endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DefaultChatTransport, type UIMessage } from 'ai';
import { CircleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveAgentNotification } from '../../functions/agent-notifications/resolve-agent-notification';
import { getAgentHost } from '../agent-host/get-agent-host';
import {
  type Conversation,
  mirroredMessages,
  mirrorMessages,
  partsArray,
  type StoredMessage,
  textOfParts,
  toUIMessages,
} from './api';
import { AgentComposer, ContextDestinationPicker, MessageScroll, useAttachments } from './composer';
import { DraftRestoredNotice } from './draft-restored-notice';
import { MessageView, TypingIndicator } from './message-view';
import { SuggestedPrompts } from './suggested-prompts';
import { useAgentDraft } from './use-agent-draft';

export interface GatewayModels {
  gateway: 'up' | 'down';
  models: string[];
}

interface AgentViewProps {
  conversation: Conversation;
  model: string;
  onModelChange: (model: string) => void;
  gateway: GatewayModels | undefined;
  system: string;
  temperature: number;
  onPersisted: () => void;
  onBranched?: ((conversation: Conversation) => void) | undefined;
}

function ModelPicker({
  model,
  onModelChange,
  gateway,
}: {
  model: string;
  onModelChange: (model: string) => void;
  gateway: GatewayModels | undefined;
}) {
  const { t } = useTranslation();
  const models = gateway?.models ?? [];
  const [custom, setCustom] = useState(false);
  const showCustom = custom || (model !== '' && !models.includes(model));
  const selectValue = showCustom ? '__custom' : model === '' ? '__default' : model;
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Select
        value={selectValue}
        onValueChange={(value) => {
          if (value === '__custom') {
            setCustom(true);
          } else {
            setCustom(false);
            onModelChange(value === '__default' ? '' : String(value));
          }
        }}
      >
        <SelectTrigger className="h-7 w-44 text-xs" aria-label={t('model')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__default">Server default</SelectItem>
          {models.map((entry) => (
            <SelectItem key={entry} value={entry}>
              {entry}
            </SelectItem>
          ))}
          <SelectItem value="__custom">{t('customModel')}</SelectItem>
        </SelectContent>
      </Select>
      {showCustom ? (
        <Input
          value={model}
          onChange={(event) => onModelChange(event.target.value)}
          placeholder="model name"
          className="h-7 w-40 text-xs"
          aria-label="Custom model name"
        />
      ) : null}
      {gateway ? (
        <span
          role="img"
          className={`size-2 shrink-0 rounded-full ${gateway.gateway === 'up' ? 'bg-success' : 'bg-destructive'}`}
          aria-label={gateway.gateway === 'up' ? 'Gateway up' : 'Gateway down'}
        />
      ) : null}
    </div>
  );
}

export function GatewayAlert({ gateway }: { gateway: GatewayModels | undefined }) {
  const { t } = useTranslation();
  if (!gateway) return null;
  if (gateway.gateway === 'down') {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>{t('gatewayDown')}</AlertTitle>
        <AlertDescription>
          The LiteLLM gateway did not answer. Check that the gateway service is running
          (dockflow-litellm), that a provider API key is set in the server .env, and that
          LITELLM_BASE_URL points at the gateway. Assistant and agent conversations still work from
          the sidebar.
        </AlertDescription>
      </Alert>
    );
  }
  if (gateway.models.length === 0) {
    return (
      <Alert>
        <CircleAlert />
        <AlertTitle>No models configured</AlertTitle>
        <AlertDescription>
          The gateway is up but lists no models. Add a model (and its provider API key in the server
          .env) to the LiteLLM gateway config, or type a model name in the picker below. Assistant
          and agent conversations still work from the sidebar.
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}

interface AgentErrorState {
  code?: string | undefined;
  message: string;
}

function parseAgentError(error: Error): AgentErrorState {
  try {
    const parsed = JSON.parse(error.message) as { error?: string | undefined; message?: string };
    if (parsed && typeof parsed === 'object' && (parsed.error || parsed.message)) {
      return { code: parsed.error, message: parsed.message ?? parsed.error ?? error.message };
    }
  } catch {
    // Plain error message.
  }
  return { message: error.message };
}

type PendingPersist = { kind: 'append'; userParts: unknown[] } | { kind: 'replace' } | null;

function AgentConversation({
  conversation,
  initialMessages,
  model,
  onModelChange,
  gateway,
  system,
  temperature,
  onPersisted,
  onBranched,
  draft,
  setDraft,
  appendDraft,
  draftRestored,
  attachments,
}: AgentViewProps & {
  initialMessages: StoredMessage[];
  draft: string;
  setDraft: (value: string) => void;
  appendDraft: (transform: (draft: string) => string) => void;
  draftRestored: boolean;
  attachments: ReturnType<typeof useAttachments>;
}) {
  const { t } = useTranslation();
  const client = getAgentHost().useAgentClient();
  const trpc = getAgentHost().useAgentApi();
  const queryClient = useQueryClient();
  const [error, setError] = useState<AgentErrorState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const pendingRef = useRef<PendingPersist>(null);
  const lastPendingRef = useRef<PendingPersist>(null);
  // Pre-edit transcript snapshot: editing truncates optimistically,
  // a failed send rolls back to exactly this (§10).
  const editSnapshotRef = useRef<UIMessage[] | null>(null);
  const editDraftRef = useRef<string | null>(null);
  const setMessagesRef = useRef<((messages: UIMessage[]) => void) | null>(null);

  // Latest request settings, read by the transport at send time.
  const requestRef = useRef({ model, system, temperature, conversationId: conversation.id });
  requestRef.current = { model, system, temperature, conversationId: conversation.id };
  const onPersistedRef = useRef(onPersisted);
  onPersistedRef.current = onPersisted;

  const transport = useMemo(
    () =>
      new DefaultChatTransport<UIMessage>({
        api: endpointUrl('/api/agent'),
        credentials: endpointCredentials(),
        prepareSendMessagesRequest: ({ messages, body }) => {
          const request = requestRef.current;
          return {
            body: {
              ...body,
              messages,
              ...(request.model ? { model: request.model } : {}),
              ...(request.system ? { system: request.system } : {}),
              temperature: request.temperature,
              conversationId: request.conversationId,
            },
          };
        },
      }),
    [],
  );

  const persist = async (finished: UIMessage, all: UIMessage[], isAbort: boolean) => {
    const pending = pendingRef.current;
    pendingRef.current = null;
    // Persist model/token/cost metadata as a data-usage part: the
    // messages table has no metadata column, and the part keeps the
    // label visible after reload (UX §20 Agent panel).
    const withUsage = (message: UIMessage): unknown[] => {
      const parts = partsArray(message.parts);
      if (!message.metadata || parts.some((part) => part.type === 'data-usage')) {
        return message.parts;
      }
      return [...parts, { type: 'data-usage', data: message.metadata }];
    };
    const stored = all.map(
      (message): StoredMessage => ({
        id: message.id,
        role: message.role,
        parts: withUsage(message),
        metadata: message.metadata,
      }),
    );
    mirrorMessages(conversation.id, stored);
    queryClient.setQueryData(
      trpc.agent.messages.list.queryKey({ conversationId: conversation.id }),
      stored as never,
    );
    if (!pending) return;
    try {
      if (pending.kind === 'append') {
        await client.agent.messages.append.mutate({
          conversationId: conversation.id,
          clientId: uuidv7(),
          role: 'user',
          parts: pending.userParts,
        });
        const assistantParts = withUsage(finished);
        if (assistantParts.length > 0 && (textOfParts(finished.parts) || !isAbort)) {
          await client.agent.messages.append.mutate({
            conversationId: conversation.id,
            clientId: uuidv7(),
            role: 'assistant',
            parts: assistantParts,
          });
        }
      } else {
        await client.agent.messages.replace.mutate({
          conversationId: conversation.id,
          messages: all.map((message) => ({ role: message.role, parts: withUsage(message) })),
        });
      }
      onPersistedRef.current();
    } catch (persistError) {
      toast.add({
        title: 'Could not save this exchange',
        description:
          persistError instanceof Error
            ? `${persistError.message} (kept in this browser)`
            : 'Kept in this browser only.',
      });
    }
  };

  const agent = useChat<UIMessage>({
    messages: toUIMessages(initialMessages),
    transport,
    onFinish: ({ message, messages, isAbort, isError }) => {
      if (isError) return; // onError reports; nothing persisted for a failed turn
      editSnapshotRef.current = null;
      editDraftRef.current = null;
      fireAndForget('persist finished agent turn', persist(message, messages, isAbort));
      // Completion away from the panel notifies with a deep link
      // back to this conversation (UX §13), like ACP turns; the
      // toast manager's notification preferences gate it.
      if (isAbort) return;
      const decision = resolveAgentNotification({
        kind: 'complete',
        documentHidden: typeof document !== 'undefined' && document.hidden,
        panelActive: getAgentHost().isAgentPanelActive(),
        enabled: backgroundNotificationSettings().enabled,
      });
      if (!decision) return;
      toast.add({
        type: decision.type,
        ...(decision.timeoutMs !== undefined ? { timeout: decision.timeoutMs } : {}),
        title: t('panelUx.agentTurnComplete', { agent: model || 'Agent' }),
        description: conversation.title,
        data: { panelId: 'agent' },
        actionProps: {
          children: t('panelUx.agentNotificationOpen'),
          onClick: () => {
            getAgentHost().requestConversation(conversation.id, conversation.title);
            getAgentHost().openPanel('agent');
          },
        },
      });
    },
    onError: (agentError) => {
      const parsed = parseAgentError(agentError);
      lastPendingRef.current = pendingRef.current;
      pendingRef.current = null;
      if (editSnapshotRef.current) {
        setMessagesRef.current?.(editSnapshotRef.current);
        editSnapshotRef.current = null;
        if (editDraftRef.current !== null) setDraft(editDraftRef.current);
        editDraftRef.current = null;
      }
      setError(parsed);
      toast.add({
        title:
          parsed.code === 'gateway-unreachable'
            ? t('gatewayDown')
            : parsed.code === 'no-model'
              ? 'No model configured'
              : 'Agent request failed',
        description: parsed.message,
      });
    },
  });

  setMessagesRef.current = agent.setMessages;
  const busy = agent.status === 'submitted' || agent.status === 'streaming';
  const wasBusyRef = useRef(false);
  const [completionAnnouncement, setCompletionAnnouncement] = useState('');
  useEffect(() => {
    if (busy) {
      wasBusyRef.current = true;
      setCompletionAnnouncement('');
    } else if (wasBusyRef.current) {
      wasBusyRef.current = false;
      setCompletionAnnouncement(t('a11y.chatComplete'));
    }
  }, [busy, t]);
  const lastUserIndex = agent.messages.map((message) => message.role).lastIndexOf('user');
  const lastAssistantIndex = agent.messages.map((message) => message.role).lastIndexOf('assistant');

  const submit = async (text: string) => {
    const trimmed = text.trim();
    const chips = getAgentHost().contextBus.getState().chips;
    if (!trimmed && attachments.attachments.length === 0 && chips.length === 0) return;
    let contextText = '';
    let contextPart: Record<string, unknown> | null = null;
    if (chips.length > 0) {
      try {
        const prepared = await client.context.prepare.mutate({ items: chips });
        contextText = prepared.rendered;
        contextPart = { type: 'data-context', data: { items: prepared.items } };
        getAgentHost().contextBus.getState().clearChips();
      } catch (prepareError) {
        toast.add({
          title: 'Context could not be prepared',
          description: prepareError instanceof Error ? prepareError.message : undefined,
        });
        return;
      }
    }
    const fullText = contextText ? `${trimmed}\n\n${contextText}` : trimmed;
    setError(null);
    const fileParts = attachments.fileParts;
    if (editingId) {
      const editIndex = agent.messages.findIndex((message) => message.id === editingId);
      editSnapshotRef.current = agent.messages;
      editDraftRef.current = text;
      if (editIndex >= 0) agent.setMessages(agent.messages.slice(0, editIndex));
      pendingRef.current = { kind: 'replace' };
      setEditingId(null);
    } else {
      pendingRef.current = {
        kind: 'append',
        userParts: [
          ...(fullText ? [{ type: 'text', text: fullText }] : []),
          ...(contextPart ? [contextPart] : []),
          ...fileParts,
        ],
      };
    }
    setDraft('');
    attachments.clear();
    void agent
      .sendMessage(fullText ? { text: fullText, files: fileParts } : { files: fileParts })
      .catch(() => {
        // Surfaced through onError / the inline alert.
      });
  };

  const regenerate = () => {
    setError(null);
    pendingRef.current = { kind: 'replace' };
    void agent.regenerate().catch((error) => {
      ignoreCaughtError(
        'regenerate agent reply',
        error,
        'the chat error state already surfaces the failure',
      );
    });
  };

  const retry = () => {
    const last = agent.messages[agent.messages.length - 1];
    setError(null);
    pendingRef.current = lastPendingRef.current ?? { kind: 'replace' };
    if (last?.role === 'user') {
      void agent.sendMessage({ parts: last.parts, messageId: last.id }).catch((error) => {
        ignoreCaughtError(
          'retry agent message',
          error,
          'the chat error state already surfaces the failure',
        );
      });
    } else {
      void agent.regenerate().catch((error) => {
        ignoreCaughtError(
          'retry agent reply',
          error,
          'the chat error state already surfaces the failure',
        );
      });
    }
  };

  const startEdit = (message: UIMessage) => {
    setEditingId(message.id);
    setDraft(textOfParts(message.parts));
    attachments.setFromParts(partsArray(message.parts));
  };

  const branchFrom = async (index: number) => {
    try {
      const branched = await client.agent.conversations.branch.mutate({
        id: conversation.id,
        messageCount: index + 1,
        titleSuffix: t('branchTitleSuffix'),
      });
      toast.add({ title: t('conversationBranched') });
      onBranched?.(branched as Conversation);
    } catch (branchError) {
      toast.add({
        title: t('branchFailed'),
        description: branchError instanceof Error ? branchError.message : undefined,
      });
    }
  };

  const stickKey = `${agent.messages.length}:${agent.messages
    .map((message) => textOfParts(message.parts).length)
    .join(',')}:${agent.status}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <span className="sr-only" role="status">
        {completionAnnouncement}
      </span>
      <MessageScroll stickKey={stickKey}>
        <GatewayAlert gateway={gateway} />
        {agent.messages.length === 0 ? (
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MessageSquare />
              </EmptyMedia>
              <EmptyTitle>{t('newAgent')}</EmptyTitle>
              <EmptyDescription>
                {model
                  ? `Ask ${model} anything.`
                  : 'Ask anything — the server default model will answer, or pick a model below.'}
              </EmptyDescription>
            </EmptyHeader>
            {!draft ? (
              <EmptyContent>
                <SuggestedPrompts onPick={setDraft} />
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          agent.messages.map((message, index) => (
            <MessageView
              key={message.id}
              message={{
                id: message.id,
                role: message.role,
                parts: message.parts,
                metadata: message.metadata,
              }}
              authorLabel={message.role === 'assistant' ? model || 'Assistant' : undefined}
              streaming={
                busy && index === agent.messages.length - 1 && message.role === 'assistant'
              }
              onEdit={!busy && index === lastUserIndex ? () => startEdit(message) : undefined}
              onRegenerate={!busy && index === lastAssistantIndex ? regenerate : undefined}
              onQuote={(text) => appendDraft((current) => quoteMessage(current, text))}
              onBranch={!busy ? () => void branchFrom(index) : undefined}
            />
          ))
        )}
        {agent.status === 'submitted' ? <TypingIndicator label="Thinking…" /> : null}
        {error ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>
              {error.code === 'gateway-unreachable'
                ? t('gatewayDown')
                : error.code === 'no-model'
                  ? 'No model configured'
                  : 'Agent request failed'}
            </AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span>{error.message}</span>
              {error.code === 'no-model' ? (
                <span>
                  Pick a model below, set a default model in Settings → Agent, or set
                  LITELLM_DEFAULT_MODEL in the server .env.
                </span>
              ) : null}
              <Button size="sm" variant="outline" onClick={retry} disabled={busy}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
      </MessageScroll>
      {editingId ? (
        <div className="flex items-center gap-2 px-4 pb-1 text-xs text-muted-foreground">
          <SquarePen className="size-3.5" />
          Editing your last message — sending replaces it and the answer after it.
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-6"
            aria-label="Cancel edit"
            onClick={() => {
              setEditingId(null);
              setDraft('');
              attachments.clear();
            }}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ) : null}
      <DraftRestoredNotice restored={draftRestored} />
      <AgentComposer
        value={draft}
        onValueChange={setDraft}
        onSubmit={submit}
        onStop={() => void agent.stop()}
        status={agent.status}
        placeholder={t('messagePlaceholder')}
        attachments={attachments}
        toolbar={
          <>
            <ContextDestinationPicker />
            <ModelPicker model={model} onModelChange={onModelChange} gateway={gateway} />
          </>
        }
      />
    </div>
  );
}

export function AgentView(props: AgentViewProps) {
  const trpc = getAgentHost().useAgentApi();
  const { draft, setDraft, appendDraft, restored } = useAgentDraft(
    `agent:${props.conversation.id}`,
  );
  const attachments = useAttachments(`agent:${props.conversation.id}`);
  const history = useQuery(
    trpc.agent.messages.list.queryOptions({ conversationId: props.conversation.id }),
  );
  const mirror = useMemo(() => mirroredMessages(props.conversation.id), [props.conversation.id]);

  if (history.isPending) {
    // Mirror renders instantly; sending waits for the server copy (it wins).
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {mirror.length > 0 ? (
          <MessageScroll stickKey={mirror.length}>
            {mirror.map((message) => (
              <MessageView key={String(message.id)} message={message} />
            ))}
          </MessageScroll>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
            <Skeleton className="h-16 w-2/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-16 w-1/2 self-end" />
          </div>
        )}
        <AgentComposer
          value={draft}
          onValueChange={setDraft}
          onSubmit={() => {}}
          disabled
          disabledReason="Loading conversation history…"
          attachments={attachments}
          toolbar={
            <ModelPicker
              model={props.model}
              onModelChange={props.onModelChange}
              gateway={props.gateway}
            />
          }
        />
      </div>
    );
  }

  const initial = (history.data as StoredMessage[] | undefined) ?? mirror;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {history.isError ? (
        <div className="px-4 pt-3">
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>Could not load history from the server</AlertTitle>
            <AlertDescription className="flex items-center gap-2">
              <span>
                {history.error instanceof Error ? history.error.message : 'Unknown error'}
                {mirror.length > 0 ? ' Showing the copy kept in this browser.' : ''}
              </span>
              <Button size="sm" variant="outline" onClick={() => void history.refetch()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : null}
      <AgentConversation
        key={`${props.conversation.id}:${history.data ? 'server' : 'mirror'}`}
        {...props}
        initialMessages={initial}
        draft={draft}
        setDraft={setDraft}
        appendDraft={appendDraft}
        draftRestored={restored}
        attachments={attachments}
      />
    </div>
  );
}
