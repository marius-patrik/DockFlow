import type {
  AgentApi,
  AgentClient,
  AgentClientMutation,
  AgentClientQuery,
  AgentContextBus,
  AgentOutputs,
  AgentQueryProcedure,
} from '@dockflow/plugin-agent/components/agent-host/agent-host-types';
import { registerAgentHost } from '@dockflow/plugin-agent/components/agent-host/register-agent-host';
import { splitMarkdownBlocks } from '@dockflow/plugin-document/functions/split-markdown-blocks';
import { useMemo } from 'react';
import { CodeBlock } from '@/components/hairline/code-block';
import { PromptComposer } from '@/components/hairline/prompt-composer';
import { StreamingText } from '@/components/hairline/streaming-answer';
import { ToolCall } from '@/components/hairline/tool-call';
import { VoiceInput } from '@/components/hairline/voice-input';
import { showUndoToast } from '@/components/undo-toast';
import i18n from '@/i18n';
import { useSession } from '@/lib/auth-client';
import { captureContext, useContextBus } from '@/lib/context-bus';
import { openFileInEditor, openPanel, type PanelId } from '@/lib/layout';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';
import './register-shell-host';

/**
 * Register the client shell as the agent plugin's host (session, the
 * typed agent/acp/assistant/context/files/chat/mcp tRPC surfaces,
 * context bus + capture, layout openers, app-store slice, i18n,
 * undo toast, Hairline vendor components and plugin-document's
 * splitMarkdownBlocks): the Agent panel, agent components and MCP
 * UI-command host live in @dockflow/plugin-agent and import
 * @dockflow/lib directly, never the client or another plugin.
 * Imported by the panel registry loaders/prefetch and the App shell
 * host loader before the plugin module, so registration happens
 * before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/queryKey/queryFilter keep the shell's cache keys and
 * imperative query/mutate calls stay identical. The compile-time
 * checks assert every declared procedure name against the real
 * router's namespaces, so router drift fails typecheck here instead
 * of at runtime. Answers are the router's own shapes; the plugin
 * declares the fields it reads, so the adapters cast each procedure
 * once.
 */
type NamesCheck<Declared, Router> = keyof Declared extends keyof Router ? true : never;
const procedureChecks: [
  NamesCheck<AgentOutputs['agent'], RouterOutputs['agent']>,
  NamesCheck<AgentOutputs['agent']['conversations'], RouterOutputs['agent']['conversations']>,
  NamesCheck<AgentOutputs['agent']['messages'], RouterOutputs['agent']['messages']>,
  NamesCheck<AgentOutputs['acp'], RouterOutputs['acp']>,
  NamesCheck<AgentOutputs['assistant'], RouterOutputs['assistant']>,
  NamesCheck<AgentOutputs['context'], RouterOutputs['context']>,
  NamesCheck<AgentOutputs['files'], RouterOutputs['files']>,
  NamesCheck<AgentOutputs['chat'], RouterOutputs['chat']>,
  NamesCheck<AgentOutputs['chat']['conversations'], RouterOutputs['chat']['conversations']>,
  NamesCheck<AgentOutputs['chat']['messages'], RouterOutputs['chat']['messages']>,
  NamesCheck<AgentOutputs['mcp'], RouterOutputs['mcp']>,
] = [true, true, true, true, true, true, true, true, true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): AgentQueryProcedure<I, O> {
  return procedure as AgentQueryProcedure<I, O>;
}

function clientQuery<I, O>(procedure: unknown): AgentClientQuery<I, O> {
  return procedure as AgentClientQuery<I, O>;
}

function clientMutation<I, O>(procedure: unknown): AgentClientMutation<I, O> {
  return procedure as AgentClientMutation<I, O>;
}

registerAgentHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  useAgentApi: () => {
    const trpc = useTRPC();
    return useMemo<AgentApi>(
      () => ({
        agent: {
          models: query(trpc.agent.models),
          conversations: {
            list: query(trpc.agent.conversations.list),
            trash: query(trpc.agent.conversations.trash),
          },
          messages: {
            list: query(trpc.agent.messages.list),
          },
        },
        acp: {
          agents: query(trpc.acp.agents),
        },
        assistant: {
          status: query(trpc.assistant.status),
        },
      }),
      [trpc],
    );
  },
  useAgentClient: () => {
    const client = useTRPCClient();
    return useMemo<AgentClient>(
      () => ({
        agent: {
          conversations: {
            list: clientQuery(client.agent.conversations.list),
            trash: clientQuery(client.agent.conversations.trash),
            create: clientMutation(client.agent.conversations.create),
            rename: clientMutation(client.agent.conversations.rename),
            delete: clientMutation(client.agent.conversations.delete),
            restore: clientMutation(client.agent.conversations.restore),
            deleteForever: clientMutation(client.agent.conversations.deleteForever),
            branch: clientMutation(client.agent.conversations.branch),
          },
          messages: {
            append: clientMutation(client.agent.messages.append),
            replace: clientMutation(client.agent.messages.replace),
          },
        },
        acp: {
          start: clientMutation(client.acp.start),
          prompt: clientMutation(client.acp.prompt),
          permission: clientMutation(client.acp.permission),
          stop: clientMutation(client.acp.stop),
          status: clientQuery(client.acp.status),
        },
        assistant: {
          send: clientMutation(client.assistant.send),
          poll: clientQuery(client.assistant.poll),
        },
        context: {
          prepare: clientMutation(client.context.prepare),
          send: clientMutation(client.context.send),
          mentions: clientQuery(client.context.mentions),
          capture: clientMutation(client.context.capture),
        },
        files: {
          read: clientQuery(client.files.read),
          write: clientMutation(client.files.write),
        },
        chat: {
          conversations: {
            setArchived: clientMutation(client.chat.conversations.setArchived),
          },
          messages: {
            list: clientQuery(client.chat.messages.list),
          },
        },
        mcp: {
          pendingUiCommands: clientQuery(client.mcp.pendingUiCommands),
          ackUiCommand: clientMutation(client.mcp.ackUiCommand),
        },
      }),
      [client],
    );
  },
  contextBus: useContextBus as unknown as AgentContextBus,
  captureContext,
  openPanel: (id) => openPanel(id as PanelId),
  openFileInEditor,
  isAgentPanelActive: () => useAppStore.getState().activePanelId === 'agent',
  requestConversation: (id, title) => useAppStore.getState().requestConversation(id, title),
  useConversationRequest: () => useAppStore((state) => state.conversationRequest),
  language: () => i18n.language,
  translate: (key) => i18n.t(key),
  showUndoToast,
  hairline: {
    promptComposer: PromptComposer,
    voiceInput: VoiceInput,
    codeBlock: CodeBlock,
    streamingText: StreamingText,
    toolCall: ToolCall,
  },
  splitMarkdownBlocks,
});
