import { describe, expect, test } from 'bun:test';
import type { AgentDraftStorage } from '../../../packages/client/src/lib/agent-drafts/agent-draft-storage';
import {
  AGENT_DRAFT_MAX_CHARS,
  AGENT_DRAFT_MAX_ENTRIES,
} from '../../../packages/client/src/lib/agent-drafts/agent-draft-types';
import { agentDraftsStorageKey } from '../../../packages/client/src/lib/agent-drafts/agent-drafts-storage-key';
import { loadAgentDrafts } from '../../../packages/client/src/lib/agent-drafts/load-agent-drafts';
import { parseAgentDrafts } from '../../../packages/client/src/lib/agent-drafts/parse-agent-drafts';
import { readAgentDraft } from '../../../packages/client/src/lib/agent-drafts/read-agent-draft';
import { upsertAgentDraft } from '../../../packages/client/src/lib/agent-drafts/upsert-agent-draft';
import { writeAgentDraft } from '../../../packages/client/src/lib/agent-drafts/write-agent-draft';

function fakeStorage(): AgentDraftStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

describe('parseAgentDrafts', () => {
  test('junk reads as no drafts', () => {
    expect(parseAgentDrafts(null)).toEqual({});
    expect(parseAgentDrafts('nope')).toEqual({});
    expect(parseAgentDrafts([1, 2])).toEqual({});
    expect(parseAgentDrafts({ a: 'text', b: null, c: { text: 42 } })).toEqual({});
  });

  test('empty and whitespace drafts are dropped, bad timestamps zeroed', () => {
    const parsed = parseAgentDrafts({
      'agent:1': { text: '  ', updatedAt: 5 },
      'agent:2': { text: 'hello', updatedAt: 'soon' },
      'agent:3': { text: 'world', updatedAt: 9 },
    });
    expect(Object.keys(parsed).sort()).toEqual(['agent:2', 'agent:3']);
    expect(parsed['agent:2']?.updatedAt).toBe(0);
  });

  test('text is capped and only the newest entries survive', () => {
    const raw: Record<string, { text: string; updatedAt: number }> = {};
    for (let i = 0; i < AGENT_DRAFT_MAX_ENTRIES + 5; i += 1) {
      raw[`agent:${i}`] = { text: 'x'.repeat(AGENT_DRAFT_MAX_CHARS + 10), updatedAt: i };
    }
    const parsed = parseAgentDrafts(raw);
    expect(Object.keys(parsed)).toHaveLength(AGENT_DRAFT_MAX_ENTRIES);
    expect(parsed['agent:0']).toBeUndefined();
    expect(parsed[`agent:${AGENT_DRAFT_MAX_ENTRIES + 4}`]?.text).toHaveLength(
      AGENT_DRAFT_MAX_CHARS,
    );
  });
});

describe('upsertAgentDraft', () => {
  test('add, update, and remove on empty/whitespace (send path)', () => {
    let drafts = upsertAgentDraft({}, 'agent:1', 'hello', 100);
    expect(drafts['agent:1']).toEqual({ text: 'hello', updatedAt: 100 });
    drafts = upsertAgentDraft(drafts, 'agent:1', 'hello world', 200);
    expect(drafts['agent:1']?.text).toBe('hello world');
    drafts = upsertAgentDraft(drafts, 'agent:2', 'other', 300);
    drafts = upsertAgentDraft(drafts, 'agent:1', '', 400);
    expect(drafts['agent:1']).toBeUndefined();
    expect(drafts['agent:2']?.text).toBe('other');
    drafts = upsertAgentDraft(drafts, 'agent:2', '   ', 500);
    expect(drafts).toEqual({});
  });

  test('input map is never mutated', () => {
    const before = { 'agent:1': { text: 'a', updatedAt: 1 } };
    upsertAgentDraft(before, 'agent:1', 'b', 2);
    expect(before['agent:1'].text).toBe('a');
  });
});

describe('agent draft storage', () => {
  test('round-trip per conversation, clear-on-send does not resurrect', () => {
    const storage = fakeStorage();
    writeAgentDraft('agent:1', 'draft one', 100, storage);
    writeAgentDraft('acp:1', 'agent draft', 200, storage);
    expect(readAgentDraft('agent:1', storage)).toBe('draft one');
    expect(readAgentDraft('acp:1', storage)).toBe('agent draft');
    expect(readAgentDraft('assistant:1', storage)).toBe('');
    writeAgentDraft('agent:1', '', 300, storage);
    expect(readAgentDraft('agent:1', storage)).toBe('');
    expect(readAgentDraft('acp:1', storage)).toBe('agent draft');
    writeAgentDraft('acp:1', '', 400, storage);
    expect(storage.map.size).toBe(0);
  });

  test('corrupt stored JSON reads as no drafts', () => {
    const storage = fakeStorage();
    storage.map.set(agentDraftsStorageKey(), '{not json');
    expect(loadAgentDrafts(storage)).toEqual({});
  });

  test('storage key is account-scoped', () => {
    expect(agentDraftsStorageKey('user-a')).toContain('user-a');
    expect(agentDraftsStorageKey('user-a')).not.toBe(agentDraftsStorageKey('user-b'));
    expect(agentDraftsStorageKey(null)).toContain('anonymous');
  });

  test('throwing storage is silent', () => {
    const storage: AgentDraftStorage = {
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
    expect(readAgentDraft('agent:1', storage)).toBe('');
    expect(() => writeAgentDraft('agent:1', 'x', 1, storage)).not.toThrow();
  });
});
