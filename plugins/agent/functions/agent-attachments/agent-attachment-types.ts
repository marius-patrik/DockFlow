/**
 * Composer attachments that survive panel close and reload (UX §20
 * Agent panel), persisted per account and per conversation beside
 * the draft text and @-context chips. The 10 MB attach cap stays;
 * persistence has its own smaller cap so localStorage quota is
 * never the failure mode — larger attachments stay session-only
 * and the composer says so when they are attached.
 */
export interface AgentAttachment {
  name: string;
  mediaType: string;
  url: string;
  size: number;
}

export interface PersistedAttachments {
  attachments: AgentAttachment[];
  updatedAt: number;
}

/** Keyed by draft id (`agent:<conversationId>`). */
export type PersistedAttachmentMap = Record<string, PersistedAttachments>;

export const AGENT_ATTACHMENTS_STORAGE_KEY = 'dockflow-agent-attachments-v1';
/** Total data-URL characters persisted per conversation. */
export const PERSISTED_ATTACHMENT_MAX_CHARS = 2_000_000;
export const PERSISTED_ATTACHMENT_MAX_COUNT = 10;
export const PERSISTED_ATTACHMENT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
