import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Clock, Sparkles } from '@dockflow/lib/components/AnimatedIcon';
import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { toast } from '@/components/ui/toast';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { useContextBus } from '@/lib/context-bus';
import { openPanel } from '@/lib/layout/panels';
import { backgroundNotificationSettings } from '@/lib/notification-preferences/notification-gate';
import { quoteMessage } from '@/lib/panel-ux/quote-message';
import { removeOptimisticMessage } from '@/lib/perf/remove-optimistic-message';
import { useTRPCClient } from '@/lib/trpc';
import { uuidv7 } from '@/lib/uuidv7';
import { useAppStore } from '@/store/app-store';
} from '@dockflow/lib/components/ui/empty';
import { toast } from '@dockflow/lib/components/ui/toast';
import { backgroundNotificationSettings } from '@dockflow/lib/notification-preferences/notification-gate';
import { quoteMessage } from '@dockflow/lib/panel-ux/quote-message';
import { removeOptimisticMessage } from '@dockflow/lib/perf/remove-optimistic-message';
import { CircleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resolveAgentNotification } from '../../functions/agent-notifications/resolve-agent-notification';
import { getAgentHost } from '../agent-host/get-agent-host';
import { type Conversation, useConversationHistory } from './api';
import { AgentComposer, ContextDestinationPicker, MessageScroll } from './composer';
import { DraftRestoredNotice } from './draft-restored-notice';
import { MessageView, TypingIndicator } from './message-view';
import { SuggestedPrompts } from './suggested-prompts';
import { useAgentDraft } from './use-agent-draft';

/**
 * Assistant conversation: assistant.send drops the message in the bridge mailbox,
 * assistant.poll is checked every 2s until done/error. Exchanges persist to
 * the conversation (user on send, assistant on done) like the other modes.
 */

const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 10 * 60 * 1000;

type PollState =
  | { kind: 'idle' }
  | { kind: 'polling'; id: string; status: 'waiting' | 'working'; deadline: number }
  | { kind: 'timed-out'; id: string }
  | { kind: 'error'; message: string; retryText?: string };

interface AssistantViewProps {
  conversation: Conversation;
  available: boolean;
  name?: string;
  onPersisted: () => void;
}

export function AssistantView({
  conversation,
  available,
  name = 'Assistant',
  onPersisted,
}: AssistantViewProps) {
  const { t } = useTranslation();
  const client = getAgentHost().useAgentClient();
  const { messages, setMessages, query } = useConversationHistory(conversation.id, true);
  const { draft, setDraft, appendDraft, restored } = useAgentDraft(`assistant:${conversation.id}`);
  const [poll, setPoll] = useState<PollState>({ kind: 'idle' });
  const pollRef = useRef(poll);
  pollRef.current = poll;
  const onPersistedRef = useRef(onPersisted);
  onPersistedRef.current = onPersisted;

  const finishWithText = useCallback(
    async (text: string) => {
      setMessages((current) => [
        ...current,
        {
          id: `local-${Date.now()}`,
          role: 'assistant',
          parts: [{ type: 'text', text }],
        },
      ]);
      try {
        await client.agent.messages.append.mutate({
          conversationId: conversation.id,
          clientId: uuidv7(),
          role: 'assistant',
          parts: [{ type: 'text', text }],
        });
        onPersistedRef.current();
      } catch (persistError) {
        toast.add({
          title: "Could not save Assistant's reply",
          description: persistError instanceof Error ? persistError.message : undefined,
        });
      }
    },
    [client, conversation.id, setMessages],
  );

  // Poll while a bridge message is outstanding.
  const pollId = poll.kind === 'polling' ? poll.id : null;
  const pollDeadline = poll.kind === 'polling' ? poll.deadline : null;
  useEffect(() => {
    if (!pollId || pollDeadline === null) return;
    const id = pollId;
    const deadline = pollDeadline;
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      if (Date.now() > deadline) {
        setPoll({ kind: 'timed-out', id });
        return;
      }
      try {
        const result = await client.assistant.poll.query({ id });
        if (cancelled || pollRef.current.kind !== 'polling' || pollRef.current.id !== id) {
          return;
        }
        if (result.status === 'done') {
          setPoll({ kind: 'idle' });
          await finishWithText(result.text ?? '');
          // A bridge reply can land minutes later (UX §13): notify
          // with a deep link when the user has moved on; watching
          // the panel is its own notification, and the toast
          // manager's notification preferences gate it.
          const decision = resolveAgentNotification({
            kind: 'complete',
            documentHidden: typeof document !== 'undefined' && document.hidden,
            panelActive: getAgentHost().isAgentPanelActive(),
            enabled: backgroundNotificationSettings().enabled,
          });
          if (decision) {
            toast.add({
              type: decision.type,
              ...(decision.timeoutMs !== undefined ? { timeout: decision.timeoutMs } : {}),
              title: t('panelUx.agentTurnComplete', { agent: name }),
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
          }
        } else if (result.status === 'error') {
          const message = result.text ?? 'Assistant bridge error';
          setPoll({ kind: 'error', message });
          toast.add({ title: 'Assistant error', description: message });
        } else if (result.status === 'waiting' || result.status === 'working') {
          const status = result.status;
          setPoll((current) =>
            current.kind === 'polling' && current.id === id ? { ...current, status } : current,
          );
        }
      } catch (pollError) {
        // Transient poll failures keep polling until the deadline.
        if (!cancelled && Date.now() > deadline) {
          setPoll({ kind: 'timed-out', id });
          toast.add({
            title: 'Could not reach the Assistant bridge',
            description: pollError instanceof Error ? pollError.message : undefined,
          });
        }
      }
    };
    const timer = setInterval(() => void tick(), POLL_INTERVAL_MS);
    fireAndForget('poll assistant run', tick());
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pollId, pollDeadline, client, finishWithText, t, name, conversation.id, conversation.title]);

  const sendToAssistant = async (text: string): Promise<boolean> => {
    try {
      const { id } = await client.assistant.send.mutate({
        conversationId: conversation.id,
        text,
      });
      setPoll({
        kind: 'polling',
        id,
        status: 'waiting',
        deadline: Date.now() + POLL_TIMEOUT_MS,
      });
      return true;
    } catch (sendError) {
      const message = sendError instanceof Error ? sendError.message : 'Could not reach Assistant';
      setPoll({ kind: 'error', message, retryText: text });
      toast.add({ title: 'Could not send to Assistant', description: message });
      return false;
    }
  };

  const submit = async (text: string) => {
    const trimmed = text.trim();
    const chips = getAgentHost().contextBus.getState().chips;
    if ((!trimmed && chips.length === 0) || poll.kind === 'polling' || !available) return;
    if (chips.length > 0) {
      // Optimistic echo (§10): the message shows instantly; the
      // server-rendered context reconciles into the same row, and a
      // refused send rolls the echo back and restores the draft
      // (chips stay attached) with the reason.
      const optimisticId = `local-${Date.now()}`;
      setDraft('');
      setMessages((current) => [
        ...current,
        {
          id: optimisticId,
          role: 'user',
          parts: [
            { type: 'text', text: trimmed },
            { type: 'data-context', data: { items: chips } },
          ],
        },
      ]);
      try {
        const result = await client.context.send.mutate({
          destination: { kind: 'assistant', conversationId: conversation.id },
          message: trimmed,
          items: chips,
        });
        getAgentHost().contextBus.getState().clearChips();
        setMessages((current) =>
          current.map((message) =>
            message.id === optimisticId
              ? {
                  ...message,
                  parts: [
                    {
                      type: 'text',
                      text: result.rendered ? `${trimmed}\n\n${result.rendered}` : trimmed,
                    },
                    { type: 'data-context', data: { items: chips } },
                  ],
                }
              : message,
          ),
        );
        if ('bridgeId' in result && result.bridgeId) {
          setPoll({
            kind: 'polling',
            id: result.bridgeId,
            status: 'waiting',
            deadline: Date.now() + POLL_TIMEOUT_MS,
          });
        }
        onPersistedRef.current();
      } catch (sendError) {
        // Rollback: optimistic echo removed, draft returns to the
        // composer (chips stay attached) so a failed send never
        // eats the typed message.
        setMessages((current) => removeOptimisticMessage(current, optimisticId));
        setDraft(trimmed);
        toast.add({
          title: 'Could not send context to Assistant',
          description: sendError instanceof Error ? sendError.message : undefined,
        });
      }
      return;
    }
    const optimisticId = `local-${Date.now()}`;
    setDraft('');
    setMessages((current) => [
      ...current,
      {
        id: optimisticId,
        role: 'user',
        parts: [{ type: 'text', text: trimmed }],
      },
    ]);
    try {
      await client.agent.messages.append.mutate({
        conversationId: conversation.id,
        clientId: uuidv7(),
        role: 'user',
        parts: [{ type: 'text', text: trimmed }],
      });
      onPersistedRef.current();
    } catch (persistError) {
      // Rollback (§10): an unsaved message is not sent onward; the
      // echo leaves the transcript and the draft comes back.
      setMessages((current) => removeOptimisticMessage(current, optimisticId));
      setDraft(trimmed);
      toast.add({
        title: 'Could not save your message',
        description: persistError instanceof Error ? persistError.message : undefined,
      });
      return;
    }
    await sendToAssistant(trimmed);
  };

  const busy = poll.kind === 'polling';
  const stickKey = `${messages.length}:${poll.kind}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MessageScroll stickKey={stickKey}>
        {messages.length === 0 ? (
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Sparkles />
              </EmptyMedia>
              <EmptyTitle>{name}</EmptyTitle>
              <EmptyDescription>
                {available
                  ? `Your assistant agent. Messages go through the bridge mailbox; replies can take a while when ${name} is busy.`
                  : t('assistantUnavailable')}
              </EmptyDescription>
            </EmptyHeader>
            {!draft ? (
              <EmptyContent>
                <SuggestedPrompts onPick={setDraft} />
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          messages.map((message) => (
            <MessageView
              key={String(message.id)}
              message={message}
              authorLabel={message.role === 'assistant' ? name : undefined}
              onQuote={(text) => appendDraft((current) => quoteMessage(current, text))}
            />
          ))
        )}
        {poll.kind === 'polling' ? (
          <TypingIndicator
            label={poll.status === 'working' ? `${name} is working…` : `Waiting for ${name}…`}
          />
        ) : null}
        {poll.kind === 'timed-out' ? (
          <Alert className="grid-cols-[auto_1fr] [&>:first-child]:row-span-2 [&>:not(:first-child)]:col-start-2">
            <Clock className="size-4 translate-y-0.5" />
            <AlertTitle>Still no reply from {name}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span>
                Ten minutes passed without an answer. {name} may be offline or busy — the message
                stays in the bridge mailbox, so a late reply is not lost.
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setPoll({
                    kind: 'polling',
                    id: poll.id,
                    status: 'waiting',
                    deadline: Date.now() + POLL_TIMEOUT_MS,
                  })
                }
              >
                Keep polling
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {poll.kind === 'error' ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>Assistant error</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span className="break-words">{poll.message}</span>
              {poll.retryText ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const text = poll.retryText;
                    if (text) void sendToAssistant(text);
                  }}
                >
                  Retry send
                </Button>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        {!available && messages.length > 0 ? (
          <Alert>
            <CircleAlert />
            <AlertTitle>{t('assistantUnavailable')}</AlertTitle>
            <AlertDescription>
              History stays readable; sending is disabled for this account.
            </AlertDescription>
          </Alert>
        ) : null}
      </MessageScroll>
      <DraftRestoredNotice restored={restored} />
      <AgentComposer
        value={draft}
        onValueChange={setDraft}
        onSubmit={(text) => void submit(text)}
        status={busy ? 'submitted' : poll.kind === 'error' ? 'error' : 'ready'}
        placeholder={`Message ${name}…`}
        disabled={!available || query.isPending}
        disabledReason={
          !available
            ? t('assistantUnavailable')
            : query.isPending
              ? 'Loading conversation history…'
              : undefined
        }
        toolbar={
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ContextDestinationPicker />
            <Sparkles className="size-3.5" />
            <span className="font-medium text-foreground">{name}</span>
            <Badge variant={available ? 'secondary' : 'destructive'} className="text-mini">
              {available ? 'bridge' : 'unavailable'}
            </Badge>
          </div>
        }
      />
    </div>
  );
}
