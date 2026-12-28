import { CircleAlert, ShieldAlert, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Play, RotateCcw } from '@/components/AnimatedIcon';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { toast } from '@/components/ui/toast';
import i18n from '@/i18n';
import { useContextBus } from '@/lib/context-bus';
import { formatCount } from '@/lib/number-format/format-count';
import { endpointUrl, getActiveRemoteServer } from '@/lib/remote-servers/active-endpoint';
import { useTRPCClient } from '@/lib/trpc';
import {
  type AcpAgent,
  type Conversation,
  type StoredMessage,
  useConversationHistory,
} from './api';
import { ChatComposer, MessageScroll } from './composer';
import { DraftRestoredNotice } from './draft-restored-notice';
import { MessageView, TypingIndicator } from './message-view';
import { useChatDraft } from './use-chat-draft';

/**
 * ACP agent conversation: acp.start spawns the agent, acp.prompt fires a
 * turn, session updates stream back over SSE. Updates render defensively —
 * known variants (message/thought chunks, tool calls, plan) get rich UI,
 * anything else becomes a JSON details block. The transcript persists to
 * the conversation as text/reasoning/acp-tool/acp-plan/acp-unknown parts.
 */

type Block =
  | { kind: 'text' | 'thought'; text: string }
  | { kind: 'tool'; tool: Record<string, unknown> }
  | { kind: 'plan'; entries: unknown[] }
  | { kind: 'file'; part: Record<string, unknown> }
  | { kind: 'unknown'; label: string; raw: unknown };

interface PermissionRequest {
  requestId: string;
  request: Record<string, unknown>;
}

type Phase = 'idle' | 'starting' | 'ready' | 'running' | 'error' | 'stopped';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function contentText(content: unknown): string | null {
  const record = asRecord(content);
  if (record.type === 'text' && typeof record.text === 'string') return record.text;
  if (record.type === 'resource_link' && typeof record.uri === 'string') {
    const name = typeof record.name === 'string' ? record.name : record.uri;
    return `[${name}](${record.uri})`;
  }
  const resource = asRecord(record.resource);
  if (record.type === 'resource' && typeof resource.text === 'string') return resource.text;
  return null;
}

function appendChunk(
  blocks: Block[],
  kind: 'text' | 'thought',
  update: Record<string, unknown>,
): Block[] {
  const content = asRecord(update.content);
  if (content.type === 'image' && typeof content.data === 'string') {
    return [
      ...blocks,
      {
        kind: 'file',
        part: {
          type: 'file',
          mediaType: typeof content.mimeType === 'string' ? content.mimeType : 'image/png',
          filename: 'agent-image',
          url: `data:${typeof content.mimeType === 'string' ? content.mimeType : 'image/png'};base64,${content.data}`,
        },
      },
    ];
  }
  const text = contentText(update.content);
  if (text === null) {
    return [...blocks, { kind: 'unknown', label: 'Agent content', raw: update.content }];
  }
  const last = blocks[blocks.length - 1];
  if (last && last.kind === kind) {
    return [...blocks.slice(0, -1), { kind, text: last.text + text }];
  }
  return [...blocks, { kind, text }];
}

const IGNORED_UPDATES = new Set([
  'user_message_chunk', // already shown as the user's own message
  'available_commands_update',
  'current_mode_update',
  'config_option_update',
  'session_info_update',
]);

function applyUpdate(blocks: Block[], update: Record<string, unknown>): Block[] {
  switch (update.sessionUpdate) {
    case 'agent_message_chunk':
      return appendChunk(blocks, 'text', update);
    case 'agent_thought_chunk':
      return appendChunk(blocks, 'thought', update);
    case 'tool_call': {
      const tool = { ...update };
      delete tool.sessionUpdate;
      const existing = blocks.findIndex(
        (block) => block.kind === 'tool' && block.tool.toolCallId === tool.toolCallId,
      );
      if (existing >= 0) {
        const next = [...blocks];
        next[existing] = {
          kind: 'tool',
          tool: { ...asRecord((blocks[existing] as { tool: unknown }).tool), ...tool },
        };
        return next;
      }
      return [...blocks, { kind: 'tool', tool }];
    }
    case 'tool_call_update': {
      const patch = { ...update };
      delete patch.sessionUpdate;
      const existing = blocks.findIndex(
        (block) => block.kind === 'tool' && block.tool.toolCallId === patch.toolCallId,
      );
      if (existing < 0) return [...blocks, { kind: 'tool', tool: patch }];
      const next = [...blocks];
      const previous = asRecord((blocks[existing] as { tool: unknown }).tool);
      // Null fields in an update mean "unchanged" in ACP; keep the old value.
      const merged = { ...previous };
      for (const [key, value] of Object.entries(patch)) {
        if (value !== null && value !== undefined) merged[key] = value;
      }
      next[existing] = { kind: 'tool', tool: merged };
      return next;
    }
    case 'plan': {
      const entries = Array.isArray(update.entries) ? update.entries : [];
      const existing = blocks.findIndex((block) => block.kind === 'plan');
      if (existing >= 0) {
        const next = [...blocks];
        next[existing] = { kind: 'plan', entries };
        return next;
      }
      return [...blocks, { kind: 'plan', entries }];
    }
    default: {
      if (typeof update.sessionUpdate === 'string' && IGNORED_UPDATES.has(update.sessionUpdate)) {
        return blocks;
      }
      const label = `Agent update (${String(update.sessionUpdate ?? 'unknown')})`;
      const last = blocks[blocks.length - 1];
      if (last?.kind === 'unknown' && last.label === label) {
        return [...blocks.slice(0, -1), { kind: 'unknown', label, raw: update }];
      }
      return [...blocks, { kind: 'unknown', label, raw: update }];
    }
  }
}

function blocksToParts(blocks: Block[]): unknown[] {
  return blocks.flatMap((block): unknown[] => {
    switch (block.kind) {
      case 'text':
        return block.text.trim() ? [{ type: 'text', text: block.text }] : [];
      case 'thought':
        return block.text.trim() ? [{ type: 'reasoning', text: block.text }] : [];
      case 'tool':
        return [{ type: 'acp-tool', tool: block.tool }];
      case 'plan':
        return [{ type: 'acp-plan', entries: block.entries }];
      case 'file':
        return [block.part];
      case 'unknown':
        return [{ type: 'acp-unknown', label: block.label, raw: block.raw }];
      default:
        return [];
    }
  });
}

interface AcpViewProps {
  conversation: Conversation;
  agent: AcpAgent | undefined;
  onPersisted: () => void;
}

export function AcpView({ conversation, agent, onPersisted }: AcpViewProps) {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const { messages, setMessages, query } = useConversationHistory(conversation.id, true);
  const { draft, setDraft, restored } = useChatDraft(`acp:${conversation.id}`);
  const [phase, setPhase] = useState<Phase>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [permissions, setPermissions] = useState<PermissionRequest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [streamDown, setStreamDown] = useState(false);
  const [usage, setUsage] = useState<{ used: number; size: number } | null>(null);

  const blocksRef = useRef<Block[]>([]);
  blocksRef.current = blocks;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const sessionIdRef = useRef<string | null>(null);
  sessionIdRef.current = sessionId;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const esRef = useRef<EventSource | null>(null);
  const turnRef = useRef({ active: false, adopted: false });
  const replayUntilRef = useRef(0);
  const replayCaptureRef = useRef<Block[] | null>(null);
  const lastPromptRef = useRef<string | null>(null);
  const onPersistedRef = useRef(onPersisted);
  onPersistedRef.current = onPersisted;

  const agentLabel = agent?.label ?? conversation.agentId ?? 'Agent';

  const appendTranscript = useCallback(
    (message: StoredMessage) => {
      setMessages((current) => [...current, message]);
    },
    [setMessages],
  );

  const persistAssistant = useCallback(
    async (parts: unknown[]) => {
      if (parts.length === 0) return;
      appendTranscript({ id: `local-${Date.now()}`, role: 'assistant', parts });
      try {
        await client.chat.messages.append.mutate({
          conversationId: conversation.id,
          role: 'assistant',
          parts,
        });
        onPersistedRef.current();
      } catch (persistError) {
        toast.add({
          title: 'Could not save the agent transcript',
          description: persistError instanceof Error ? persistError.message : undefined,
        });
      }
    },
    [appendTranscript, client, conversation.id],
  );

  /** End the current turn: move live blocks into the transcript + persist. */
  const finalizeTurn = (nextPhase: Phase, errorNote?: string) => {
    if (!turnRef.current.active) {
      setBlocks([]);
      setPermissions([]);
      setPhase(nextPhase);
      return;
    }
    turnRef.current = { active: false, adopted: false };
    const parts = blocksToParts(blocksRef.current);
    if (errorNote) parts.push({ type: 'text', text: `⚠ ${errorNote}` });
    setBlocks([]);
    setPermissions([]);
    setPhase(nextPhase);
    void persistAssistant(parts);
  };

  const checkSessionAlive = async (id: string): Promise<boolean> => {
    try {
      const sessions = await client.acp.status.query();
      const found = sessions.find((session) => session.sessionId === id);
      return Boolean(found && found.status === 'running');
    } catch {
      return false;
    }
  };

  const handleEvent = (event: Record<string, unknown>) => {
    if (event.type === 'update') {
      const update = asRecord(event.update);
      if (update.sessionUpdate === 'usage_update') {
        if (typeof update.used === 'number' && typeof update.size === 'number') {
          setUsage({ used: update.used, size: update.size });
        }
        return;
      }
      setBlocks((current) => applyUpdate(current, update));
      return;
    }
    if (event.type === 'permission') {
      const requestId = String(event.requestId ?? '');
      if (!requestId) return;
      setPermissions((current) =>
        current.some((entry) => entry.requestId === requestId)
          ? current
          : [...current, { requestId, request: asRecord(event.request) }],
      );
      return;
    }
    if (event.type === 'done') {
      if (Date.now() < replayUntilRef.current) {
        // Replayed completion of an earlier turn: segment the replay and
        // remember the turn in case it finished while this view was away
        // and was never persisted (checked after the replay window).
        if (blocksRef.current.length > 0) replayCaptureRef.current = blocksRef.current;
        setBlocks([]);
        setPermissions([]);
        return;
      }
      const stopReason = typeof event.stopReason === 'string' ? event.stopReason : '';
      finalizeTurn(
        stopReason === 'cancelled' ? 'stopped' : 'ready',
        stopReason === 'cancelled' ? 'Turn cancelled.' : undefined,
      );
      if (stopReason === 'cancelled') {
        setSessionId(null);
        esRef.current?.close();
        esRef.current = null;
      }
      return;
    }
    if (event.type === 'error') {
      const message = typeof event.message === 'string' ? event.message : 'Agent error';
      setError(message);
      toast.add({ title: `${agentLabel} error`, description: message });
      const id = sessionIdRef.current;
      void (async () => {
        const alive = id ? await checkSessionAlive(id) : false;
        finalizeTurn(alive ? 'ready' : 'error', message);
        if (!alive) {
          setSessionId(null);
          esRef.current?.close();
          esRef.current = null;
        }
      })();
    }
  };
  const handleEventRef = useRef(handleEvent);
  handleEventRef.current = handleEvent;

  const openStream = useCallback(
    (id: string, replay: boolean) => {
      esRef.current?.close();
      setStreamDown(false);
      replayUntilRef.current = replay ? Date.now() + 600 : 0;
      if (replay) {
        setBlocks([]);
        setPermissions([]);
        replayCaptureRef.current = null;
        // After the replay burst: if a turn completed while this view was
        // unmounted (adopted session, transcript still ends with the user
        // message), persist the captured turn instead of dropping it.
        setTimeout(() => {
          const captured = replayCaptureRef.current;
          replayCaptureRef.current = null;
          if (!captured || captured.length === 0) return;
          const transcript = messagesRef.current;
          const lastRole = transcript[transcript.length - 1]?.role;
          if (turnRef.current.adopted || (!turnRef.current.active && lastRole === 'user')) {
            turnRef.current = { active: false, adopted: false };
            setPhase((current) => (current === 'running' ? 'ready' : current));
            void persistAssistant(blocksToParts(captured));
          }
        }, 750);
      }
      const source = new EventSource(
        endpointUrl(`/api/acp/events?sessionId=${encodeURIComponent(id)}`),
        { withCredentials: Boolean(getActiveRemoteServer()) },
      );
      esRef.current = source;
      source.onmessage = (message) => {
        try {
          handleEventRef.current(JSON.parse(message.data) as Record<string, unknown>);
        } catch {
          // Ignore malformed events / heartbeats.
        }
      };
      source.onerror = () => {
        // EventSource would auto-reconnect and replay the whole buffer,
        // duplicating blocks. Close and offer a manual reconnect instead
        // (replay segmentation rebuilds the live turn).
        source.close();
        if (esRef.current === source) esRef.current = null;
        if (phaseRef.current === 'running' || phaseRef.current === 'ready') {
          setStreamDown(true);
        }
      };
    },
    [persistAssistant],
  );

  const startSession = async (): Promise<string | null> => {
    if (!conversation.agentId) {
      setError('This conversation has no agent assigned.');
      return null;
    }
    setPhase('starting');
    setError(null);
    try {
      const { sessionId: id } = await client.acp.start.mutate({
        agentId: conversation.agentId,
        conversationId: conversation.id,
      });
      setSessionId(id);
      sessionIdRef.current = id;
      openStream(id, false);
      setPhase('ready');
      return id;
    } catch (startError) {
      const message = startError instanceof Error ? startError.message : 'Could not start agent';
      setError(message);
      setPhase('error');
      toast.add({ title: `Could not start ${agentLabel}`, description: message });
      return null;
    }
  };

  // Adopt a still-running session for this conversation (panel remount /
  // conversation switch) instead of orphaning the agent process.
  const adoptedRef = useRef(false);
  useEffect(() => {
    if (adoptedRef.current) return;
    adoptedRef.current = true;
    void (async () => {
      try {
        const sessions = await client.acp.status.query();
        const found = sessions.find(
          (session) => session.conversationId === conversation.id && session.status === 'running',
        );
        if (!found || sessionIdRef.current) return;
        setSessionId(found.sessionId);
        sessionIdRef.current = found.sessionId;
        if (found.prompting) {
          turnRef.current = { active: true, adopted: true };
          setPhase('running');
        } else {
          setPhase('ready');
        }
        openStream(found.sessionId, true);
      } catch {
        // No session to adopt; a fresh one starts on first prompt.
      }
    })();
  }, [client, conversation.id, openStream]);

  useEffect(
    () => () => {
      esRef.current?.close();
      esRef.current = null;
    },
    [],
  );

  const submit = async (text: string, skipUserAppend = false) => {
    let trimmed = text.trim();
    const chips = useContextBus.getState().chips;
    if ((!trimmed && chips.length === 0) || phase === 'running' || phase === 'starting') return;
    let contextPart: Record<string, unknown> | null = null;
    if (chips.length > 0) {
      try {
        const prepared = await client.context.prepare.mutate({ items: chips });
        trimmed = prepared.rendered ? `${trimmed}\n\n${prepared.rendered}` : trimmed;
        contextPart = { type: 'data-context', data: { items: prepared.items } };
        useContextBus.getState().clearChips();
      } catch (prepareError) {
        toast.add({
          title: 'Context could not be prepared',
          description: prepareError instanceof Error ? prepareError.message : undefined,
        });
        return;
      }
    }
    setError(null);
    lastPromptRef.current = trimmed;
    let id = sessionIdRef.current;
    if (!id || phase === 'stopped' || phase === 'error') {
      id = await startSession();
      if (!id) return;
    }
    if (!skipUserAppend) {
      appendTranscript({
        id: `local-${Date.now()}`,
        role: 'user',
        parts: [{ type: 'text', text: trimmed }, ...(contextPart ? [contextPart] : [])],
      });
      try {
        await client.chat.messages.append.mutate({
          conversationId: conversation.id,
          role: 'user',
          parts: [{ type: 'text', text: trimmed }, ...(contextPart ? [contextPart] : [])],
        });
        onPersistedRef.current();
      } catch (persistError) {
        toast.add({
          title: 'Could not save your message',
          description: persistError instanceof Error ? persistError.message : undefined,
        });
      }
    }
    setDraft('');
    setBlocks([]);
    setPermissions([]);
    turnRef.current = { active: true, adopted: false };
    setPhase('running');
    try {
      await client.acp.prompt.mutate({ sessionId: id, text: trimmed });
    } catch (promptError) {
      const message = promptError instanceof Error ? promptError.message : 'Prompt failed';
      turnRef.current = { active: false, adopted: false };
      setError(message);
      const alive = await checkSessionAlive(id);
      setPhase(alive ? 'ready' : 'error');
      if (!alive) setSessionId(null);
      toast.add({ title: `${agentLabel} prompt failed`, description: message });
    }
  };

  const stopSession = async () => {
    const id = sessionIdRef.current;
    if (!id) return;
    try {
      await client.acp.stop.mutate({ sessionId: id });
    } catch {
      // Already gone; the done/cancelled path below still settles the UI.
    }
    // The backend emits done(cancelled); if it does not arrive, settle here.
    // Guard on the session id so a quick restart is not torn down by this.
    setTimeout(() => {
      if (sessionIdRef.current !== null && sessionIdRef.current !== id) return;
      if (turnRef.current.active) finalizeTurn('stopped', 'Turn cancelled.');
      else setPhase('stopped');
      setSessionId(null);
      esRef.current?.close();
      esRef.current = null;
    }, 1200);
  };

  const restartSession = async () => {
    const id = sessionIdRef.current;
    if (id) {
      // Close the stream first so the old session's done(cancelled) cannot
      // finalize into the fresh session; settle the turn locally instead.
      esRef.current?.close();
      esRef.current = null;
      if (turnRef.current.active) finalizeTurn('stopped', 'Turn cancelled.');
      try {
        await client.acp.stop.mutate({ sessionId: id });
      } catch {
        // Ignore: starting fresh either way.
      }
      setSessionId(null);
      sessionIdRef.current = null;
    }
    turnRef.current = { active: false, adopted: false };
    setBlocks([]);
    setPermissions([]);
    await startSession();
  };

  const answerPermission = async (requestId: string, optionId: string | null) => {
    const id = sessionIdRef.current;
    if (!id) return;
    try {
      await client.acp.permission.mutate({ sessionId: id, requestId, optionId });
      setPermissions((current) => current.filter((entry) => entry.requestId !== requestId));
    } catch (permissionError) {
      const message =
        permissionError instanceof Error ? permissionError.message : 'Permission failed';
      toast.add({ title: 'Permission answer failed', description: message });
      if (message.includes('Unknown permission')) {
        setPermissions((current) => current.filter((entry) => entry.requestId !== requestId));
      }
    }
  };

  const busy = phase === 'running' || phase === 'starting';
  const showLive = blocks.length > 0 && (phase === 'running' || turnRef.current.active);
  const stickKey = `${messages.length}:${blocks.length}:${JSON.stringify(blocks).length}:${permissions.length}:${phase}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MessageScroll stickKey={stickKey}>
        {messages.length === 0 && !showLive ? (
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Bot />
              </EmptyMedia>
              <EmptyTitle>{agentLabel}</EmptyTitle>
              <EmptyDescription>
                {agent?.description ?? 'ACP coding agent.'}
                {agent ? (
                  <>
                    {' '}
                    Runs{' '}
                    <code className="font-mono text-xs">
                      {[agent.command, ...agent.args].join(' ')}
                    </code>{' '}
                    in the project root and asks before sensitive actions.
                  </>
                ) : null}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || Boolean(sessionId)}
                onClick={() => void startSession()}
              >
                <Play /> Start session
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          messages.map((message) => (
            <MessageView
              key={String(message.id)}
              message={message}
              authorLabel={message.role === 'assistant' ? agentLabel : undefined}
            />
          ))
        )}
        {showLive ? (
          <MessageView
            message={{
              id: 'acp-live',
              role: 'assistant',
              parts: blocksToParts(blocks),
            }}
            authorLabel={agentLabel}
            streaming={phase === 'running'}
          />
        ) : null}
        {phase === 'starting' ? <TypingIndicator label={`Starting ${agentLabel}…`} /> : null}
        {phase === 'running' && blocks.length === 0 ? (
          <TypingIndicator label={`${agentLabel} is working…`} />
        ) : null}
        {permissions.map(({ requestId, request }) => {
          const toolCall = asRecord(request.toolCall);
          const options = Array.isArray(request.options) ? request.options.map(asRecord) : [];
          return (
            <Alert key={requestId}>
              <ShieldAlert />
              <AlertTitle>Permission requested</AlertTitle>
              <AlertDescription className="flex flex-col gap-2">
                <span>
                  {typeof toolCall.title === 'string'
                    ? toolCall.title
                    : `${agentLabel} wants to run a tool.`}
                </span>
                {toolCall.rawInput !== undefined ? (
                  <pre className="max-h-40 overflow-auto rounded-md bg-muted/50 p-2 font-mono text-[11px] whitespace-pre-wrap">
                    {JSON.stringify(toolCall.rawInput, null, 2)}
                  </pre>
                ) : null}
                <span className="flex flex-wrap gap-1.5">
                  {options.map((option) => (
                    <Button
                      key={String(option.optionId)}
                      size="sm"
                      variant={
                        typeof option.kind === 'string' && option.kind.startsWith('reject')
                          ? 'destructive'
                          : 'default'
                      }
                      onClick={() => void answerPermission(requestId, String(option.optionId))}
                    >
                      {typeof option.name === 'string' ? option.name : String(option.optionId)}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void answerPermission(requestId, null)}
                  >
                    Cancel
                  </Button>
                </span>
              </AlertDescription>
            </Alert>
          );
        })}
        {streamDown ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>Agent event stream disconnected</AlertTitle>
            <AlertDescription className="flex items-center gap-2">
              <span>The agent may still be working.</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const id = sessionIdRef.current;
                  if (id) openStream(id, true);
                }}
              >
                Reconnect
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{agentLabel} error</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span className="break-words">{error}</span>
              <span className="flex gap-1.5">
                {lastPromptRef.current && phase !== 'running' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const text = lastPromptRef.current;
                      if (text) void submit(text, true);
                    }}
                  >
                    Retry prompt
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={() => void restartSession()}>
                  <RotateCcw /> Restart agent
                </Button>
              </span>
            </AlertDescription>
          </Alert>
        ) : null}
      </MessageScroll>
      <DraftRestoredNotice restored={restored} />
      <ChatComposer
        value={draft}
        onValueChange={setDraft}
        onSubmit={(text) => void submit(text)}
        onStop={() => void stopSession()}
        status={
          phase === 'running'
            ? 'streaming'
            : phase === 'starting'
              ? 'submitted'
              : phase === 'error'
                ? 'error'
                : 'ready'
        }
        placeholder={`Ask ${agentLabel}…`}
        disabled={query.isPending}
        disabledReason={query.isPending ? 'Loading conversation history…' : undefined}
        toolbar={
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <Bot className="size-3.5 shrink-0" />
            <span className="max-w-36 truncate font-medium text-foreground">{agentLabel}</span>
            <Badge
              variant={phase === 'error' ? 'destructive' : 'secondary'}
              className="text-[10px]"
            >
              {phase === 'idle' ? 'not started' : phase === 'ready' ? 'ready' : phase}
            </Badge>
            {usage ? (
              <span>
                {formatCount(usage.used, i18n.language)} / {formatCount(usage.size, i18n.language)}{' '}
                tokens
              </span>
            ) : null}
            {sessionId && phase !== 'running' ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1.5 text-xs"
                  onClick={() => void restartSession()}
                >
                  <RotateCcw className="size-3.5" /> Restart
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1.5 text-xs"
                  onClick={() => void stopSession()}
                >
                  <Square className="size-3.5" /> Stop
                </Button>
              </>
            ) : null}
            {!sessionId && phase !== 'starting' ? (
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1.5 text-xs"
                onClick={() => void startSession()}
              >
                <Play className="size-3.5" /> Start
              </Button>
            ) : null}
            <span className="sr-only">{t('agents')}</span>
          </div>
        }
      />
    </div>
  );
}
