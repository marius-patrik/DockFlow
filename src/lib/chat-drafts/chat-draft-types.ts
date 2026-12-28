/**
 * Chat draft recovery (UX phase 27, docs/plans/ux-phase27.md).
 * One draft per conversation across the Chat, ACP and Assistant
 * composers, persisted on this device so switching conversation,
 * closing the panel, reloading or crashing never loses typed text.
 */

export interface ChatDraft {
  text: string;
  updatedAt: number;
}

/** Keyed by kind-prefixed draft id (`chat:<id>`, `acp:<id>`, `assistant:<id>`). */
export type ChatDraftMap = Record<string, ChatDraft>;

/** Base localStorage key; scoped per account via `accountMirrorKey`. */
export const CHAT_DRAFTS_STORAGE_KEY = 'dockflow-chat-drafts-v1';

/** A draft longer than this is truncated, never stored unbounded. */
export const CHAT_DRAFT_MAX_CHARS = 20_000;

/** Only the most recent drafts are kept; older ones are evicted. */
export const CHAT_DRAFT_MAX_ENTRIES = 100;
