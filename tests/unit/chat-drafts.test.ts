import { describe, expect, test } from 'bun:test';
import {
  type ChatDraftStorage,
  chatDraftsStorageKey,
  loadChatDrafts,
  readChatDraft,
  writeChatDraft,
} from '../../src/lib/chat-drafts/chat-draft-storage';
import {
  CHAT_DRAFT_MAX_CHARS,
  CHAT_DRAFT_MAX_ENTRIES,
} from '../../src/lib/chat-drafts/chat-draft-types';
import { parseChatDrafts } from '../../src/lib/chat-drafts/parse-chat-drafts';
import { upsertChatDraft } from '../../src/lib/chat-drafts/upsert-chat-draft';

function fakeStorage(): ChatDraftStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

describe('parseChatDrafts', () => {
  test('junk reads as no drafts', () => {
    expect(parseChatDrafts(null)).toEqual({});
    expect(parseChatDrafts('nope')).toEqual({});
    expect(parseChatDrafts([1, 2])).toEqual({});
    expect(parseChatDrafts({ a: 'text', b: null, c: { text: 42 } })).toEqual({});
  });

  test('empty and whitespace drafts are dropped, bad timestamps zeroed', () => {
    const parsed = parseChatDrafts({
      'chat:1': { text: '  ', updatedAt: 5 },
      'chat:2': { text: 'hello', updatedAt: 'soon' },
      'chat:3': { text: 'world', updatedAt: 9 },
    });
    expect(Object.keys(parsed).sort()).toEqual(['chat:2', 'chat:3']);
    expect(parsed['chat:2']?.updatedAt).toBe(0);
  });

  test('text is capped and only the newest entries survive', () => {
    const raw: Record<string, { text: string; updatedAt: number }> = {};
    for (let i = 0; i < CHAT_DRAFT_MAX_ENTRIES + 5; i += 1) {
      raw[`chat:${i}`] = { text: 'x'.repeat(CHAT_DRAFT_MAX_CHARS + 10), updatedAt: i };
    }
    const parsed = parseChatDrafts(raw);
    expect(Object.keys(parsed)).toHaveLength(CHAT_DRAFT_MAX_ENTRIES);
    expect(parsed['chat:0']).toBeUndefined();
    expect(parsed[`chat:${CHAT_DRAFT_MAX_ENTRIES + 4}`]?.text).toHaveLength(CHAT_DRAFT_MAX_CHARS);
  });
});

describe('upsertChatDraft', () => {
  test('add, update, and remove on empty/whitespace (send path)', () => {
    let drafts = upsertChatDraft({}, 'chat:1', 'hello', 100);
    expect(drafts['chat:1']).toEqual({ text: 'hello', updatedAt: 100 });
    drafts = upsertChatDraft(drafts, 'chat:1', 'hello world', 200);
    expect(drafts['chat:1']?.text).toBe('hello world');
    drafts = upsertChatDraft(drafts, 'chat:2', 'other', 300);
    drafts = upsertChatDraft(drafts, 'chat:1', '', 400);
    expect(drafts['chat:1']).toBeUndefined();
    expect(drafts['chat:2']?.text).toBe('other');
    drafts = upsertChatDraft(drafts, 'chat:2', '   ', 500);
    expect(drafts).toEqual({});
  });

  test('input map is never mutated', () => {
    const before = { 'chat:1': { text: 'a', updatedAt: 1 } };
    upsertChatDraft(before, 'chat:1', 'b', 2);
    expect(before['chat:1'].text).toBe('a');
  });
});

describe('chat draft storage', () => {
  test('round-trip per conversation, clear-on-send does not resurrect', () => {
    const storage = fakeStorage();
    writeChatDraft('chat:1', 'draft one', 100, storage);
    writeChatDraft('acp:1', 'agent draft', 200, storage);
    expect(readChatDraft('chat:1', storage)).toBe('draft one');
    expect(readChatDraft('acp:1', storage)).toBe('agent draft');
    expect(readChatDraft('assistant:1', storage)).toBe('');
    writeChatDraft('chat:1', '', 300, storage);
    expect(readChatDraft('chat:1', storage)).toBe('');
    expect(readChatDraft('acp:1', storage)).toBe('agent draft');
    writeChatDraft('acp:1', '', 400, storage);
    expect(storage.map.size).toBe(0);
  });

  test('corrupt stored JSON reads as no drafts', () => {
    const storage = fakeStorage();
    storage.map.set(chatDraftsStorageKey(), '{not json');
    expect(loadChatDrafts(storage)).toEqual({});
  });

  test('storage key is account-scoped', () => {
    expect(chatDraftsStorageKey('user-a')).toContain('user-a');
    expect(chatDraftsStorageKey('user-a')).not.toBe(chatDraftsStorageKey('user-b'));
    expect(chatDraftsStorageKey(null)).toContain('anonymous');
  });

  test('throwing storage is silent', () => {
    const storage: ChatDraftStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(readChatDraft('chat:1', storage)).toBe('');
    expect(() => writeChatDraft('chat:1', 'x', 1, storage)).not.toThrow();
  });
});
