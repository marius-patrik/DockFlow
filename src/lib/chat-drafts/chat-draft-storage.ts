import { accountMirrorKey } from '@/lib/account-epoch';
import { CHAT_DRAFTS_STORAGE_KEY, type ChatDraftMap } from './chat-draft-types';
import { parseChatDrafts } from './parse-chat-drafts';
import { upsertChatDraft } from './upsert-chat-draft';

/** Minimal storage surface, injectable for tests. */
export interface ChatDraftStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): ChatDraftStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Account-scoped storage key: an account switch never surfaces the
 * previous account's drafts (docs/plans/ux-phase27.md).
 */
export function chatDraftsStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey(CHAT_DRAFTS_STORAGE_KEY)
    : accountMirrorKey(CHAT_DRAFTS_STORAGE_KEY, userId);
}

/** Load the current account's drafts; any failure reads as none. */
export function loadChatDrafts(storage: ChatDraftStorage | null = defaultStorage()): ChatDraftMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(chatDraftsStorageKey());
    return raw === null ? {} : parseChatDrafts(JSON.parse(raw) as unknown);
  } catch {
    return {};
  }
}

/** Persist the draft map; quota/private-mode failures are silent. */
export function saveChatDrafts(
  drafts: ChatDraftMap,
  storage: ChatDraftStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    if (Object.keys(drafts).length === 0) {
      storage.removeItem(chatDraftsStorageKey());
    } else {
      storage.setItem(chatDraftsStorageKey(), JSON.stringify(drafts));
    }
  } catch {
    // A draft is a convenience, never a crash.
  }
}

/**
 * Read-modify-write one draft against storage, so two composers
 * (or a composer and a stale closure) cannot clobber each other's
 * entries. Returns the text now stored for `draftId` ('' if none).
 */
export function writeChatDraft(
  draftId: string,
  text: string,
  now: number = Date.now(),
  storage: ChatDraftStorage | null = defaultStorage(),
): string {
  const next = upsertChatDraft(loadChatDrafts(storage), draftId, text, now);
  saveChatDrafts(next, storage);
  return next[draftId]?.text ?? '';
}

/** The saved draft text for one conversation ('' when none). */
export function readChatDraft(
  draftId: string,
  storage: ChatDraftStorage | null = defaultStorage(),
): string {
  return loadChatDrafts(storage)[draftId]?.text ?? '';
}
