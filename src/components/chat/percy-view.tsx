import { CircleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Sparkles } from '@/components/AnimatedIcon';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { toast } from '@/components/ui/toast';
import { useContextBus } from '@/lib/context-bus';
import { useTRPCClient } from '@/lib/trpc';
import { type Conversation, useConversationHistory } from './api';
import { ChatComposer, ContextDestinationPicker, MessageScroll } from './composer';
import { DraftRestoredNotice } from './draft-restored-notice';
import { MessageView, TypingIndicator } from './message-view';
import { useChatDraft } from './use-chat-draft';

/**
 * Percy conversation: percy.send drops the message in the bridge mailbox,
 * percy.poll is checked every 2s until done/error. Exchanges persist to
 * the conversation (user on send, assistant on done) like the other modes.
 */

const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 10 * 60 * 1000;

type PollState =
  | { kind: 'idle' }
  | { kind: 'polling'; id: string; status: 'waiting' | 'working'; deadline: number }
  | { kind: 'timed-out'; id: string }
  | { kind: 'error'; message: string; retryText?: string };

interface PercyViewProps {
  conversation: Conversation;
  available: boolean;
  onPersisted: () => void;
}

export function PercyView({ conversation, available, onPersisted }: PercyViewProps) {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const { messages, setMessages, query } = useConversationHistory(conversation.id, true);
  const { draft, setDraft, restored } = useChatDraft(`percy:${conversation.id}`);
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
        await client.chat.messages.append.mutate({
          conversationId: conversation.id,
          role: 'assistant',
          parts: [{ type: 'text', text }],
        });
        onPersistedRef.current();
      } catch (persistError) {
        toast.add({
          title: "Could not save Percy's reply",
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
        const result = await client.percy.poll.query({ id });
        if (cancelled || pollRef.current.kind !== 'polling' || pollRef.current.id !== id) {
          return;
        }
        if (result.status === 'done') {
          setPoll({ kind: 'idle' });
          await finishWithText(result.text ?? '');
        } else if (result.status === 'error') {
          const message = result.text ?? 'Percy bridge error';
          setPoll({ kind: 'error', message });
          toast.add({ title: 'Percy error', description: message });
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
            title: 'Could not reach the Percy bridge',
            description: pollError instanceof Error ? pollError.message : undefined,
          });
        }
      }
    };
    const timer = setInterval(() => void tick(), POLL_INTERVAL_MS);
    void tick();
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pollId, pollDeadline, client, finishWithText]);

  const sendToPercy = async (text: string): Promise<boolean> => {
    try {
      const { id } = await client.percy.send.mutate({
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
      const message = sendError instanceof Error ? sendError.message : 'Could not reach Percy';
      setPoll({ kind: 'error', message, retryText: text });
      toast.add({ title: 'Could not send to Percy', description: message });
      return false;
    }
  };

  const submit = async (text: string) => {
    const trimmed = text.trim();
    const chips = useContextBus.getState().chips;
    if ((!trimmed && chips.length === 0) || poll.kind === 'polling' || !available) return;
    if (chips.length > 0) {
      setDraft('');
      try {
        const result = await client.context.send.mutate({
          destination: { kind: 'percy', conversationId: conversation.id },
          message: trimmed,
          items: chips,
        });
        useContextBus.getState().clearChips();
        setMessages((current) => [
          ...current,
          {
            id: `local-${Date.now()}`,
            role: 'user',
            parts: [
              {
                type: 'text',
                text: result.rendered ? `${trimmed}\n\n${result.rendered}` : trimmed,
              },
              { type: 'data-context', data: { items: chips } },
            ],
          },
        ]);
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
        toast.add({
          title: 'Could not send context to Percy',
          description: sendError instanceof Error ? sendError.message : undefined,
        });
      }
      return;
    }
    setDraft('');
    setMessages((current) => [
      ...current,
      {
        id: `local-${Date.now()}`,
        role: 'user',
        parts: [{ type: 'text', text: trimmed }],
      },
    ]);
    try {
      await client.chat.messages.append.mutate({
        conversationId: conversation.id,
        role: 'user',
        parts: [{ type: 'text', text: trimmed }],
      });
      onPersistedRef.current();
    } catch (persistError) {
      toast.add({
        title: 'Could not save your message',
        description: persistError instanceof Error ? persistError.message : undefined,
      });
    }
    await sendToPercy(trimmed);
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
              <EmptyTitle>Percy</EmptyTitle>
              <EmptyDescription>
                {available
                  ? 'Your Muse agent. Messages go through the Percy bridge mailbox; replies can take a while when Percy is busy.'
                  : t('percyUnavailable')}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          messages.map((message) => (
            <MessageView
              key={String(message.id)}
              message={message}
              authorLabel={message.role === 'assistant' ? 'Percy' : undefined}
            />
          ))
        )}
        {poll.kind === 'polling' ? (
          <TypingIndicator
            label={poll.status === 'working' ? 'Percy is working…' : 'Waiting for Percy…'}
          />
        ) : null}
        {poll.kind === 'timed-out' ? (
          <Alert className="grid-cols-[auto_1fr] [&>:first-child]:row-span-2 [&>:not(:first-child)]:col-start-2">
            <Clock className="size-4 translate-y-0.5" />
            <AlertTitle>Still no reply from Percy</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span>
                Ten minutes passed without an answer. Percy may be offline or busy — the message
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
            <AlertTitle>Percy error</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span className="break-words">{poll.message}</span>
              {poll.retryText ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const text = poll.retryText;
                    if (text) void sendToPercy(text);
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
            <AlertTitle>{t('percyUnavailable')}</AlertTitle>
            <AlertDescription>
              History stays readable; sending is disabled for this account.
            </AlertDescription>
          </Alert>
        ) : null}
      </MessageScroll>
      <DraftRestoredNotice restored={restored} />
      <ChatComposer
        value={draft}
        onValueChange={setDraft}
        onSubmit={(text) => void submit(text)}
        status={busy ? 'submitted' : poll.kind === 'error' ? 'error' : 'ready'}
        placeholder="Message Percy…"
        disabled={!available || query.isPending}
        disabledReason={
          !available
            ? t('percyUnavailable')
            : query.isPending
              ? 'Loading conversation history…'
              : undefined
        }
        toolbar={
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ContextDestinationPicker />
            <Sparkles className="size-3.5" />
            <span className="font-medium text-foreground">Percy</span>
            <Badge variant={available ? 'secondary' : 'destructive'} className="text-[10px]">
              {available ? 'bridge' : 'unavailable'}
            </Badge>
          </div>
        }
      />
    </div>
  );
}
