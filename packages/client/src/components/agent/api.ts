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

export const MIRROR_KEY = 'dockflow-agent';

export const MAX_MIRRORED_MESSAGES = 200;

/** Data URLs bigger than this stay server-side only (localStorage quota). */
export const MAX_MIRRORED_FILE_URL = 100_000;

export interface AgentMirror {
  conversations: Conversation[];
  selectedId: number | null;
  model: string;
  messages: Record<string, StoredMessage[]>;
}

export const EMPTY_MIRROR: AgentMirror = {
  conversations: [],
  selectedId: null,
  model: '',
  messages: {},
};
