/** Part 2 of 2 — split from ../acp-view.tsx; entry re-exports all parts. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Bot, Play, RotateCcw } from '@dockflow/lib/components/AnimatedIcon';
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
import i18n from '@/i18n';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { useContextBus } from '@/lib/context-bus';
import { openPanel } from '@/lib/layout/panels';
import { backgroundNotificationSettings } from '@/lib/notification-preferences/notification-gate';
import { formatCount } from '@/lib/number-format/format-count';
import { permissionDecisionRecord } from '@/lib/panel-ux/permission-decision-record';
import { permissionOptionScope } from '@/lib/panel-ux/permission-option-scope';
import { quoteMessage } from '@/lib/panel-ux/quote-message';
import { removeOptimisticMessage } from '@/lib/perf/remove-optimistic-message';
import { useTRPCClient } from '@/lib/trpc';
import { uuidv7 } from '@/lib/uuidv7';
import { useAppStore } from '@/store/app-store';
} from '@dockflow/lib/components/ui/empty';
import { toast } from '@dockflow/lib/components/ui/toast';
import { backgroundNotificationSettings } from '@dockflow/lib/notification-preferences/notification-gate';
import { formatCount } from '@dockflow/lib/number-format/format-count';
import { permissionDecisionRecord } from '@dockflow/lib/panel-ux/permission-decision-record';
import { permissionOptionScope } from '@dockflow/lib/panel-ux/permission-option-scope';
import { quoteMessage } from '@dockflow/lib/panel-ux/quote-message';
import { removeOptimisticMessage } from '@dockflow/lib/perf/remove-optimistic-message';
import { endpointUrl, getActiveRemoteServer } from '@dockflow/lib/remote-servers/active-endpoint';
import { CircleAlert, ShieldAlert, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type AgentNotificationKind,
  resolveAgentNotification,
} from '../../../functions/agent-notifications/resolve-agent-notification';
import { getAgentHost } from '../../agent-host/get-agent-host';
import { type StoredMessage, useConversationHistory } from '../api';
import { AgentComposer, MessageScroll } from '../composer';
import { DraftRestoredNotice } from '../draft-restored-notice';
import { MessageView, TypingIndicator } from '../message-view';
import { SuggestedPrompts } from '../suggested-prompts';
import { useAgentDraft } from '../use-agent-draft';
import type { AcpViewProps, Block, PermissionRequest, Phase } from './part-01';
import { applyUpdate, asRecord, blocksToParts } from './part-01';

export function AcpView({ conversation, agent, onPersisted }: AcpViewProps) {
  const { t } = useTranslation();
  const client = getAgentHost().useAgentClient();
  const { messages, setMessages, query } = useConversationHistory(conversation.id, true);
  const { draft, setDraft, appendDraft, restored } = useAgentDraft(`acp:${conversation.id}`);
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
  const permissionsRef = useRef<PermissionRequest[]>([]);
  permissionsRef.current = permissions;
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

  /** Toast with an Open deep link when the user is not looking here (§13). */
  const notifyAgentEvent = (kind: AgentNotificationKind, toolTitle?: string) => {
    const decision = resolveAgentNotification({
      kind,
      documentHidden: typeof document !== 'undefined' && document.hidden,
      panelActive: getAgentHost().isAgentPanelActive(),
      enabled: backgroundNotificationSettings().enabled,
    });
    if (!decision) return;
    toast.add({
      type: decision.type,
      ...(decision.timeoutMs !== undefined ? { timeout: decision.timeoutMs } : {}),
      title:
        kind === 'permission'
          ? t('panelUx.agentPermissionWaiting', { agent: agentLabel })
          : t('panelUx.agentTurnComplete', { agent: agentLabel }),
      description: kind === 'permission' ? (toolTitle ?? conversation.title) : conversation.title,
      data: { panelId: 'agent' },
      actionProps: {
        children: t('panelUx.agentNotificationOpen'),
        onClick: () => {
          getAgentHost().requestConversation(conversation.id, conversation.title);
          getAgentHost().openPanel('agent');
        },
      },
    });
  };
  const notifyAgentEventRef = useRef(notifyAgentEvent);
  notifyAgentEventRef.current = notifyAgentEvent;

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
        await client.agent.messages.append.mutate({
          conversationId: conversation.id,
          clientId: uuidv7(),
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
    fireAndForget('persist finished ACP turn', persistAssistant(parts));
  };

  const checkSessionAlive = async (id: string): Promise<boolean> => {
    try {
      const sessions = await client.acp.status.query();
      const found = sessions.find((session) => session.sessionId === id);
      return Boolean(found && found.status === 'running');
    } catch (error) {
      ignoreCaughtError(
        'check ACP session status',
        error,
        'a failed status check reads as the session no longer running',
      );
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
      const request = asRecord(event.request);
      if (!permissionsRef.current.some((entry) => entry.requestId === requestId)) {
        const toolTitle = asRecord(request.toolCall).title;
        notifyAgentEventRef.current(
          'permission',
          typeof toolTitle === 'string' ? toolTitle : undefined,
        );
      }
      setPermissions((current) =>
        current.some((entry) => entry.requestId === requestId)
          ? current
          : [...current, { requestId, request }],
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
      if (stopReason !== 'cancelled' && turnRef.current.active) {
        notifyAgentEventRef.current('complete');
      }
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
      fireAndForget(
        'finalise ACP turn after error',
        (async () => {
          const alive = id ? await checkSessionAlive(id) : false;
          finalizeTurn(alive ? 'ready' : 'error', message);
          if (!alive) {
            setSessionId(null);
            esRef.current?.close();
            esRef.current = null;
          }
        })(),
      );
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
            fireAndForget('persist captured ACP turn', persistAssistant(blocksToParts(captured)));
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
    fireAndForget(
      'adopt running ACP session',
      (async () => {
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
      })(),
    );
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
    const chips = getAgentHost().contextBus.getState().chips;
    if ((!trimmed && chips.length === 0) || phase === 'running' || phase === 'starting') return;
    let contextPart: Record<string, unknown> | null = null;
    if (chips.length > 0) {
      try {
        const prepared = await client.context.prepare.mutate({ items: chips });
        trimmed = prepared.rendered ? `${trimmed}\n\n${prepared.rendered}` : trimmed;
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
    setError(null);
    lastPromptRef.current = trimmed;
    // Optimistic echo (§10): the prompt shows before the session
    // starts; a failed start rolls the echo back and restores the
    // draft and context chips.
    const optimisticId = `local-${Date.now()}`;
    if (!skipUserAppend) {
      appendTranscript({
        id: optimisticId,
        role: 'user',
        parts: [{ type: 'text', text: trimmed }, ...(contextPart ? [contextPart] : [])],
      });
      setDraft('');
    }
    let id = sessionIdRef.current;
    if (!id || phase === 'stopped' || phase === 'error') {
      id = await startSession();
      if (!id) {
        if (!skipUserAppend) {
          setMessages((current) => removeOptimisticMessage(current, optimisticId));
          setDraft(text);
          if (chips.length > 0) getAgentHost().contextBus.getState().addChips(chips);
        }
        return;
      }
    }
    if (!skipUserAppend) {
      try {
        await client.agent.messages.append.mutate({
          conversationId: conversation.id,
          clientId: uuidv7(),
          role: 'user',
          parts: [{ type: 'text', text: trimmed }, ...(contextPart ? [contextPart] : [])],
        });
        onPersistedRef.current();
      } catch (persistError) {
        setMessages((current) => removeOptimisticMessage(current, optimisticId));
        setDraft(text);
        if (chips.length > 0) getAgentHost().contextBus.getState().addChips(chips);
        toast.add({
          title: 'Could not save your message',
          description: persistError instanceof Error ? persistError.message : undefined,
        });
        return;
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

  const answerPermission = async (
    requestId: string,
    optionId: string | null,
    request?: Record<string, unknown>,
  ) => {
    const id = sessionIdRef.current;
    if (!id) return;
    try {
      await client.acp.permission.mutate({ sessionId: id, requestId, optionId });
      setPermissions((current) => current.filter((entry) => entry.requestId !== requestId));
      // Audit trail (UX §20 Agent panel): the answered decision is
      // recorded in the transcript beside the tool call and
      // persisted with the turn, exact action/scope/time included.
      if (request) {
        const toolCall = asRecord(request.toolCall);
        const options = Array.isArray(request.options) ? request.options.map(asRecord) : [];
        const chosen = options.find((option) => String(option.optionId) === optionId);
        const decision = permissionDecisionRecord({
          title: toolCall.title,
          rawInput: toolCall.rawInput,
          optionName: chosen?.name,
          optionKind: chosen?.kind,
          cancelled: optionId === null,
          decidedAt: new Date(),
        });
        setBlocks((current) => [...current, { kind: 'permission', decision: { ...decision } }]);
      }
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
              {!draft ? <SuggestedPrompts onPick={setDraft} /> : null}
            </EmptyContent>
          </Empty>
        ) : (
          messages.map((message) => (
            <MessageView
              key={String(message.id)}
              message={message}
              authorLabel={message.role === 'assistant' ? agentLabel : undefined}
              onQuote={(text) => appendDraft((current) => quoteMessage(current, text))}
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
        {permissions.length > 1 ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t('panelUx.agentPermissionQueue', { count: permissions.length })}
          </p>
        ) : null}
        {permissions.map(({ requestId, request }) => {
          const toolCall = asRecord(request.toolCall);
          const options = Array.isArray(request.options) ? request.options.map(asRecord) : [];
          return (
            <Alert key={requestId}>
              <ShieldAlert />
              <AlertTitle>{t('panelUx.permissionTitle')}</AlertTitle>
              <AlertDescription className="flex flex-col gap-2">
                <span>
                  {typeof toolCall.title === 'string'
                    ? toolCall.title
                    : t('panelUx.permissionWants', { agent: agentLabel })}
                </span>
                {toolCall.rawInput !== undefined ? (
                  <pre className="max-h-40 overflow-auto rounded-md bg-muted/50 p-2 font-mono text-caption whitespace-pre-wrap">
                    {JSON.stringify(toolCall.rawInput, null, 2)}
                  </pre>
                ) : null}
                <span className="flex flex-wrap gap-1.5">
                  {options.map((option) => {
                    const scope = permissionOptionScope(option.kind, option.name);
                    return (
                      <Button
                        key={String(option.optionId)}
                        size="sm"
                        variant={scope.scope.startsWith('reject') ? 'destructive' : 'default'}
                        onClick={() =>
                          void answerPermission(requestId, String(option.optionId), request)
                        }
                      >
                        <span className="flex flex-col items-start leading-compact">
                          <span>
                            {typeof option.name === 'string'
                              ? option.name
                              : String(option.optionId)}
                          </span>
                          <span className="text-mini font-normal opacity-80">
                            {t(`panelUx.${scope.labelKey}`)}
                          </span>
                        </span>
                      </Button>
                    );
                  })}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void answerPermission(requestId, null, request)}
                  >
                    {t('panelUx.permissionCancel')}
                  </Button>
                </span>
                {options.some(
                  (option) => permissionOptionScope(option.kind, option.name).remembered,
                ) ? (
                  <span className="text-xs text-muted-foreground">
                    {t('panelUx.permissionRememberNote')}
                  </span>
                ) : null}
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
      <AgentComposer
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
            <Badge variant={phase === 'error' ? 'destructive' : 'secondary'} className="text-mini">
              {phase === 'idle' ? 'not started' : phase === 'ready' ? 'ready' : phase}
            </Badge>
            {usage ? (
              <span>
                {formatCount(usage.used, getAgentHost().language())} /{' '}
                {formatCount(usage.size, getAgentHost().language())} tokens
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
