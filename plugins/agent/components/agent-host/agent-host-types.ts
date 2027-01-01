import type { ContextItem } from '@dockflow/lib/context-bus-core';
import type { ContextTarget } from '@dockflow/lib/context-target';
import type { UseQueryOptions } from '@tanstack/react-query';
import type { ComponentType, HTMLAttributes, ReactNode } from 'react';

/** Signed-in user the Agent surfaces gate on. */
export interface AgentSession {
  user: { id: string; name?: string | null; email?: string | null };
}

export type AgentConversationKind = 'agent' | 'acp' | 'assistant';

/** agent.conversations row (the panel's Conversation shape). */
export interface AgentConversationRow {
  id: number;
  title: string;
  model: string | null;
  kind: AgentConversationKind;
  agentId: string | null;
  /** Per-conversation message seq counter + owner read cursor (#297). */
  lastSeq: number;
  lastReadSeq: number;
  unreadCount: number;
  /** Archive timestamp; null = active. */
  archivedAt: string | null;
  /** Trash timestamp; null = live. */
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** agent.messages row (the panel's StoredMessage shape). */
export interface AgentStoredMessageRow {
  id: number | string;
  seq?: number | null;
  role: string;
  parts: unknown;
  createdAt?: string;
  metadata?: unknown;
}

/** acp.agents row. */
export interface AgentAcpAgentRow {
  id: string;
  label: string;
  command: string;
  args: string[];
  description: string;
}

/** agent.models answer: gateway reachability + model names. */
export interface AgentGatewayModels {
  gateway: 'up' | 'down';
  models: string[];
}

/**
 * One server query procedure the Agent surfaces call through React
 * Query: the client registers the real tRPC procedure, whose
 * queryOptions / queryKey / queryFilter keep the cache keys identical
 * to the shell's. The client glue asserts every declared procedure
 * name against the real router, so drift fails typecheck at
 * registration, never at runtime.
 */
export interface AgentQueryProcedure<Input, Output> {
  queryOptions: (
    input?: Input | undefined,
    options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (input?: Partial<Input>) => readonly unknown[];
  queryFilter: (input?: Partial<Input>) => { queryKey: readonly unknown[] };
}

/** One imperative server query (tRPC client `.query`). */
export interface AgentClientQuery<Input, Output> {
  query: (...args: Input extends void ? [] : [input: Input]) => Promise<Output>;
}

/** One imperative server mutation (tRPC client `.mutate`). */
export interface AgentClientMutation<Input, Output> {
  mutate: (input: Input) => Promise<Output>;
}

/** Declared outputs, asserted by name against the real router at
 * registration (client store/register-agent-host). */
export interface AgentOutputs {
  agent: {
    models: AgentGatewayModels;
    conversations: {
      list: { items: AgentConversationRow[]; nextCursor: string | null };
      trash: { items: AgentConversationRow[]; nextCursor: string | null };
      create: AgentConversationRow;
      rename: unknown;
      delete: unknown;
      restore: unknown;
      deleteForever: unknown;
      branch: AgentConversationRow;
    };
    messages: {
      list: AgentStoredMessageRow[];
      append: unknown;
      replace: unknown;
    };
  };
  acp: {
    agents: AgentAcpAgentRow[];
    start: { sessionId: string };
    prompt: unknown;
    permission: unknown;
    stop: unknown;
    status: Array<{
      sessionId: string;
      conversationId: number;
      status: string;
      prompting: boolean;
    }>;
  };
  assistant: {
    status: { available: boolean; name: string };
    send: { conversationId: number; afterSeq: number };
    poll: { status: 'waiting' } | { status: 'done'; seq: number; text: string };
    pending: Array<{
      conversationId: number;
      title: string;
      messages: Array<{
        id: string;
        seq: number;
        text: string;
        parts: unknown;
        createdAt: string;
      }>;
    }>;
    reply: { id: string; seq: number };
  };
  context: {
    prepare: { rendered: string; items: ContextItem[] };
    send: { rendered: string; assistantAfterSeq?: number };
    mentions: { files: string[] };
    capture: { items: ContextItem[] };
  };
  files: {
    read: { content: string };
    write: unknown;
  };
  chat: {
    conversations: {
      setArchived: unknown;
    };
    messages: {
      list: Array<{ role: string; parts: unknown; createdAt?: string }>;
    };
  };
  mcp: {
    pendingUiCommands: Array<{ id: string; kind: string; target: string }>;
    ackUiCommand: unknown;
  };
}

type Query<Input, Output> = AgentQueryProcedure<Input, Output>;
type ClientQuery<Input, Output> = AgentClientQuery<Input, Output>;
type ClientMutation<Input, Output> = AgentClientMutation<Input, Output>;

/** React Query half: conversations/models/messages/agents/status. */
export interface AgentApi {
  agent: {
    models: Query<void, AgentOutputs['agent']['models']>;
    conversations: {
      list: Query<
        { limit?: number; cursor?: string },
        AgentOutputs['agent']['conversations']['list']
      >;
      trash: Query<
        { limit?: number; cursor?: string },
        AgentOutputs['agent']['conversations']['trash']
      >;
    };
    messages: {
      list: Query<{ conversationId: number }, AgentOutputs['agent']['messages']['list']>;
    };
  };
  acp: {
    agents: Query<void, AgentOutputs['acp']['agents']>;
  };
  assistant: {
    status: Query<void, AgentOutputs['assistant']['status']>;
  };
}

/**
 * Imperative tRPC client half across the eight namespaces the Agent
 * surfaces call (agent, acp, assistant, context, files, chat, mcp):
 * conversation/message writes, ACP session control, Assistant direct-API
 * send/poll, context prepare/send/mentions/capture, snippet file
 * read/write, chat export/archive and the MCP UI-command queue.
 */
export interface AgentClient {
  agent: {
    conversations: {
      list: ClientQuery<
        { limit?: number; cursor?: string },
        AgentOutputs['agent']['conversations']['list']
      >;
      trash: ClientQuery<
        { limit?: number; cursor?: string },
        AgentOutputs['agent']['conversations']['trash']
      >;
      create: ClientMutation<
        {
          kind: AgentConversationKind;
          title?: string | undefined;
          model?: string | null | undefined;
          agentId?: string | null | undefined;
        },
        AgentOutputs['agent']['conversations']['create']
      >;
      rename: ClientMutation<
        { id: number; title: string },
        AgentOutputs['agent']['conversations']['rename']
      >;
      delete: ClientMutation<{ id: number }, AgentOutputs['agent']['conversations']['delete']>;
      restore: ClientMutation<{ id: number }, AgentOutputs['agent']['conversations']['restore']>;
      deleteForever: ClientMutation<
        { id: number },
        AgentOutputs['agent']['conversations']['deleteForever']
      >;
      branch: ClientMutation<
        { id: number; messageCount: number; titleSuffix: string },
        AgentOutputs['agent']['conversations']['branch']
      >;
    };
    messages: {
      append: ClientMutation<
        { conversationId: number; role: string; parts: unknown[]; clientId?: string },
        AgentOutputs['agent']['messages']['append']
      >;
      replace: ClientMutation<
        {
          conversationId: number;
          messages: Array<{ role: string; parts: unknown[] }>;
        },
        AgentOutputs['agent']['messages']['replace']
      >;
    };
  };
  acp: {
    start: ClientMutation<
      { agentId: string; conversationId: number },
      AgentOutputs['acp']['start']
    >;
    prompt: ClientMutation<{ sessionId: string; text: string }, AgentOutputs['acp']['prompt']>;
    permission: ClientMutation<
      { sessionId: string; requestId: string; optionId: string | null },
      AgentOutputs['acp']['permission']
    >;
    stop: ClientMutation<{ sessionId: string }, AgentOutputs['acp']['stop']>;
    status: ClientQuery<void, AgentOutputs['acp']['status']>;
  };
  assistant: {
    send: ClientMutation<{ conversationId: number }, AgentOutputs['assistant']['send']>;
    poll: ClientQuery<
      { conversationId: number; afterSeq: number },
      AgentOutputs['assistant']['poll']
    >;
  };
  context: {
    prepare: ClientMutation<{ items: ContextItem[] }, AgentOutputs['context']['prepare']>;
    send: ClientMutation<
      {
        destination: { kind: 'assistant'; conversationId: number };
        message: string;
        items: ContextItem[];
      },
      AgentOutputs['context']['send']
    >;
    mentions: ClientQuery<{ query: string }, AgentOutputs['context']['mentions']>;
    capture: ClientMutation<{ kind: 'diff' }, AgentOutputs['context']['capture']>;
  };
  files: {
    read: ClientQuery<{ path: string }, AgentOutputs['files']['read']>;
    write: ClientMutation<{ path: string; content: string }, AgentOutputs['files']['write']>;
  };
  chat: {
    conversations: {
      setArchived: ClientMutation<
        { id: number; archived: boolean },
        AgentOutputs['chat']['conversations']['setArchived']
      >;
    };
    messages: {
      list: ClientQuery<{ conversationId: number }, AgentOutputs['chat']['messages']['list']>;
    };
  };
  mcp: {
    pendingUiCommands: ClientQuery<void, AgentOutputs['mcp']['pendingUiCommands']>;
    ackUiCommand: ClientMutation<
      { id: string; result: string },
      AgentOutputs['mcp']['ackUiCommand']
    >;
  };
}

/** Context-bus destination (last used persists client-side). */
export type AgentContextDestination =
  { kind: 'agent' } | { kind: 'assistant' } | { kind: 'acp'; agentId?: string };

/** The client context-bus store slice the composer/views read. */
export interface AgentContextBusState {
  chips: ContextItem[];
  destination: AgentContextDestination;
  pendingMessage: string | null;
  setPendingMessage: (message: string | null) => void;
  addChips: (items: ContextItem[]) => void;
  removeChip: (id: string) => void;
  clearChips: () => void;
  hydrateChips: () => void;
  setDestination: (destination: AgentContextDestination) => void;
}

/** Zustand-shaped context bus: selector hook plus getState. */
export interface AgentContextBus {
  <T>(selector: (state: AgentContextBusState) => T): T;
  getState: () => AgentContextBusState;
}

export type AgentComposerStatus = 'ready' | 'submitted' | 'streaming' | 'error';
export type AgentVoiceStatus = 'idle' | 'listening' | 'transcribing' | 'blocked' | 'error';
export type AgentToolCallStatus = 'preparing' | 'running' | 'done' | 'error' | 'denied';

/**
 * Hairline vendor components the Agent surfaces render, injected by
 * the client glue (vendor code stays client-owned): prompt composer,
 * voice input, code block, streaming answer and tool call. Prop
 * shapes declare exactly what the surfaces pass.
 */
export interface AgentHairline {
  promptComposer: ComponentType<{
    value?: string | undefined;
    onValueChange?: ((value: string) => void) | undefined;
    onSubmit: (value: string) => void;
    onStop?: (() => void) | undefined;
    status?: AgentComposerStatus | undefined;
    placeholder?: string | undefined;
    disabled?: boolean | undefined;
    disabledReason?: ReactNode | undefined;
    onFilesSelected?: ((files: File[]) => void) | undefined;
    attachments?: ReactNode | undefined;
    toolbar?: ReactNode | undefined;
    attachIcon?: ReactNode | undefined;
    allowEmpty?: boolean | undefined;
    autoFocus?: boolean | undefined;
  }>;
  voiceInput: ComponentType<
    HTMLAttributes<HTMLDivElement> & {
      status: AgentVoiceStatus;
      transcript?: string;
      startedAt?: number;
      onStart?: () => void;
      onStop?: () => void;
      onCancel?: () => void;
      errorText?: string;
    }
  >;
  codeBlock: ComponentType<
    HTMLAttributes<HTMLDivElement> & {
      code: string;
      language?: string | undefined;
      streaming?: boolean | undefined;
      collapseAfter?: number | undefined;
      onOpenInEditor?: (() => void | Promise<void>) | undefined;
      openLabel?: string | undefined;
    }
  >;
  streamingText: ComponentType<
    Omit<HTMLAttributes<HTMLDivElement>, 'content'> & {
      status?: 'streaming' | 'done' | 'stopped' | 'error';
      children?: ReactNode;
    }
  >;
  toolCall: ComponentType<
    Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
      name: string;
      title?: string | undefined;
      status: AgentToolCallStatus;
      input?: unknown | undefined;
      output?: unknown | undefined;
      renderOutput?: ((output: unknown) => ReactNode) | undefined;
      errorText?: string | undefined;
      defaultOpen?: boolean | undefined;
    }
  >;
}

/**
 * The shell's half of the Agent surfaces, registered before they load
 * (client store/register-agent-host): session, the typed tRPC
 * surfaces above, the context bus + capture, layout openers, the
 * app-store slice (agent-panel active, conversation request deep
 * link), i18n language/translate for non-hook callers, the undo
 * toast, Hairline vendor components and plugin-document's
 * splitMarkdownBlocks injected (never a plugin->plugin edge).
 * Shell components (AnimatedIcon, FormErrorSummary, PanelStates, Tip,
 * ui alert/alert-dialog/badge/button/dialog/dropdown-menu/empty/
 * input/label/select/skeleton/toast) and shell functions (account
 * mirror, caught-error, clipboard, context-target, download, drag,
 * form errors, keybindings, microcopy, notification gate, number
 * format, omnibar, panel-ux, perf, send-key, settings, switcher,
 * toolbar/toolbar-focus, with-content-keys) live in @dockflow/lib
 * and are imported directly. Every member has a signed-out /
 * local-only default, so the surfaces degrade before/without
 * registration (core boots with the plugin absent); unregistered
 * procedures and helpers error typed.
 */
export interface AgentHost {
  useSession: () => { data: AgentSession | null | undefined; isPending: boolean };
  useAgentApi: () => AgentApi;
  useAgentClient: () => AgentClient;
  contextBus: AgentContextBus;
  captureContext: (target: ContextTarget) => Promise<ContextItem[]>;
  openPanel: (id: string) => void;
  openFileInEditor: (path: string, options?: { permanent?: boolean }) => void;
  isAgentPanelActive: () => boolean;
  requestConversation: (id: number, title: string) => void;
  useConversationRequest: () => { id: number; nonce: number } | null;
  language: () => string;
  translate: (key: string) => string;
  showUndoToast: (title: string, onUndo: () => void, id?: string) => void;
  hairline: AgentHairline;
  splitMarkdownBlocks: (text: string) => string[];
}
