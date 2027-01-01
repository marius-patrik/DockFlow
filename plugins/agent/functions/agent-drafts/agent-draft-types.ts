/**
 * Agent draft recovery (UX phase 27, .agents/requirements/ux-phase27.md).
 * One draft per conversation across the Agent, ACP and Assistant
 * composers, persisted on this device so switching conversation,
 * closing the panel, reloading or crashing never loses typed text.
 */

export interface AgentDraft {
  text: string;
  updatedAt: number;
}

/** Keyed by kind-prefixed draft id (`agent:<id>`, `acp:<id>`, `assistant:<id>`). */
export type AgentDraftMap = Record<string, AgentDraft>;

/** Base localStorage key; scoped per account via `accountMirrorKey`. */
export const AGENT_DRAFTS_STORAGE_KEY = 'dockflow-chat-drafts-v1';

/** A draft longer than this is truncated, never stored unbounded. */
export const AGENT_DRAFT_MAX_CHARS = 20_000;

/** Only the most recent drafts are kept; older ones are evicted. */
export const AGENT_DRAFT_MAX_ENTRIES = 100;
