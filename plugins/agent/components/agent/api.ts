import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { UIMessage } from 'ai';
import { useEffect, useRef, useState } from 'react';
import { getAgentHost } from '../agent-host/get-agent-host';

/**
 * Agent panel data layer.
 *
 * Server contract (packages/server/src/agent.ts, acp.ts, assistant.ts):
 * - POST /api/agent {messages, model?, system?, temperature?, conversationId?}
 *   -> AI SDK UI message stream; errors JSON {error, message}.
 * - tRPC agent.models / agent.conversations.* / agent.messages.*
 * - tRPC acp.agents/start/prompt/permission/stop/status +
 *   SSE GET /api/acp/events?sessionId=
 * - tRPC assistant.status/send/poll (direct API; pending/reply are the assistant agent side over MCP)
 *
 * Everything also mirrors to localStorage ("data everywhere"): the mirror
 * renders instantly on open, the server copy wins as soon as it loads.
 */

export type ConversationKind = 'agent' | 'acp' | 'assistant';

export interface Conversation {
  id: number;
  title: string;
  model: string | null;
  kind: ConversationKind;
  agentId: string | null;
  /** Per-conversation message seq counter + owner read cursor (#297). */
  lastSeq: number;
  lastReadSeq: number;
  unreadCount: number;
  /** Archive timestamp; null = active. Mirror rows predating it normalise to null on load. */
  archivedAt: string | null;
  /** Trash timestamp; null = live. Trashed rows come from the trash query only. */
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMessage {
  id: number | string;
  /** Per-conversation sequence (#297); absent on pre-slice mirror rows. */
  seq?: number | null;
  role: string;
  /** UIMessage parts for agent/Assistant; agent parts + acp-* parts for agents. */
  parts: unknown;
  createdAt?: string;
  /** Live-only (usage etc.); not persisted by agent.messages. */
  metadata?: unknown;
}

export interface AcpAgent {
  id: string;
  label: string;
  command: string;
  args: string[];
  description: string;
}

export function conversationTitle(conversation: Conversation, fallback: string): string {
  return conversation.title.trim() || fallback;
}

/** Parts as an array; tolerates a bare string / single object from storage. */
export function partsArray(parts: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(parts)) {
    return parts.filter(
      (part): part is Record<string, unknown> =>
        Boolean(part) && typeof part === 'object' && !Array.isArray(part),
    );
  }
  if (typeof parts === 'string' && parts) return [{ type: 'text', text: parts }];
  if (parts && typeof parts === 'object') return [parts as Record<string, unknown>];
  return [];
}

export function textOfParts(parts: unknown): string {
  return partsArray(parts)
    .filter((part) => part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('\n\n');
}

export function toUIMessages(messages: StoredMessage[]): UIMessage[] {
  return messages
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .map((message) => ({
      id: String(message.id),
      role: message.role as 'user' | 'assistant',
      parts: partsArray(message.parts) as UIMessage['parts'],
    }));
}

// --- localStorage mirror -----------------------------------------------------

const MIRROR_KEY = 'dockflow-agent';
const MAX_MIRRORED_MESSAGES = 200;
/** Data URLs bigger than this stay server-side only (localStorage quota). */
const MAX_MIRRORED_FILE_URL = 100_000;

export interface AgentMirror {
  conversations: Conversation[];
  selectedId: number | null;
  model: string;
  messages: Record<string, StoredMessage[]>;
}

const EMPTY_MIRROR: AgentMirror = { conversations: [], selectedId: null, model: '', messages: {} };

export function loadMirror(): AgentMirror {
  try {
    const raw = readScopedMirror(MIRROR_KEY);
    if (!raw) return EMPTY_MIRROR;
    const parsed = JSON.parse(raw) as Partial<AgentMirror>;
    return {
      // Mirrors written before #297 lack the seq/cursor fields.
      conversations: Array.isArray(parsed.conversations)
        ? parsed.conversations.map((conversation) => ({
            ...conversation,
            lastSeq: conversation.lastSeq ?? 0,
            lastReadSeq: conversation.lastReadSeq ?? 0,
            unreadCount: conversation.unreadCount ?? 0,
            archivedAt: conversation.archivedAt ?? null,
          }))
        : [],
      selectedId: typeof parsed.selectedId === 'number' ? parsed.selectedId : null,
      model: typeof parsed.model === 'string' ? parsed.model : '',
      messages: parsed.messages && typeof parsed.messages === 'object' ? parsed.messages : {},
    };
  } catch {
    return EMPTY_MIRROR;
  }
}

function stripLargeFiles(messages: StoredMessage[]): StoredMessage[] {
  return messages.slice(-MAX_MIRRORED_MESSAGES).map((message) => ({
    ...message,
    metadata: undefined,
    parts: partsArray(message.parts).map((part) =>
      part.type === 'file' &&
      typeof part.url === 'string' &&
      part.url.length > MAX_MIRRORED_FILE_URL
        ? { ...part, url: '', truncated: true }
        : part,
    ),
  }));
}

export function saveMirror(patch: Partial<AgentMirror>): void {
  try {
    const next = { ...loadMirror(), ...patch };
    if (patch.messages) {
      next.messages = Object.fromEntries(
        Object.entries(patch.messages).map(([id, messages]) => [id, stripLargeFiles(messages)]),
      );
    }
    writeScopedMirror(MIRROR_KEY, JSON.stringify(next));
  } catch {
    // Storage full/blocked: the server copy still persists.
  }
}

export function mirrorMessages(conversationId: number, messages: StoredMessage[]): void {
  const mirror = loadMirror();
  saveMirror({ messages: { ...mirror.messages, [String(conversationId)]: messages } });
}

export function mirroredMessages(conversationId: number): StoredMessage[] {
  return loadMirror().messages[String(conversationId)] ?? [];
}

// --- history hook (ACP / Assistant transcript state) ------------------------------

/**
 * Mutable transcript for one conversation: seeded from the local mirror,
 * replaced by the server copy when it loads (server wins), mirrored back
 * on every change after that.
 */
export function useConversationHistory(conversationId: number, enabled: boolean) {
  const trpc = getAgentHost().useAgentApi();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...trpc.agent.messages.list.queryOptions({ conversationId }),
    enabled,
  });
  const [messages, setMessages] = useState<StoredMessage[]>(() => mirroredMessages(conversationId));
  const serverLoaded = useRef(false);

  useEffect(() => {
    if (!query.data || serverLoaded.current) return;
    serverLoaded.current = true;
    setMessages(query.data as StoredMessage[]);
  }, [query.data]);

  useEffect(() => {
    if (serverLoaded.current || query.isError) {
      mirrorMessages(conversationId, messages);
      // Keep the query cache current so a remount seeds from the latest
      // transcript instead of the pre-append server copy.
      queryClient.setQueryData(
        trpc.agent.messages.list.queryKey({ conversationId }),
        messages as never,
      );
    }
  }, [conversationId, messages, query.isError, queryClient, trpc]);

  return { messages, setMessages, query, serverLoaded: serverLoaded.current };
}
