import { describe, expect, test } from 'bun:test';
import { conversationAutoTitle } from '../../../packages/server/src/agent/conversation-auto-title';
import { firstTextPart } from '../../../packages/server/src/agent/first-text-part';
import { gatewayHeaders } from '../../../packages/server/src/agent/gateway-headers';
import { litellmBaseUrl } from '../../../packages/server/src/agent/litellm-base-url';
import { serializeConversation } from '../../../packages/server/src/agent/serialize-conversation';

describe('agent helpers', () => {
  test('litellmBaseUrl strips trailing slashes and defaults to loopback', () => {
    const previous = process.env.LITELLM_BASE_URL;
    try {
      delete process.env.LITELLM_BASE_URL;
      expect(litellmBaseUrl()).toBe('http://127.0.0.1:4000/v1');
      process.env.LITELLM_BASE_URL = 'http://127.0.0.1:4000/v1///';
      expect(litellmBaseUrl()).toBe('http://127.0.0.1:4000/v1');
    } finally {
      if (previous === undefined) delete process.env.LITELLM_BASE_URL;
      else process.env.LITELLM_BASE_URL = previous;
    }
  });

  test('gatewayHeaders carries the master key only when configured', () => {
    const previous = process.env.LITELLM_MASTER_KEY;
    try {
      delete process.env.LITELLM_MASTER_KEY;
      expect(gatewayHeaders()).toEqual({});
      process.env.LITELLM_MASTER_KEY = 'test-key';
      expect(gatewayHeaders()).toEqual({ authorization: 'Bearer test-key' });
    } finally {
      if (previous === undefined) delete process.env.LITELLM_MASTER_KEY;
      else process.env.LITELLM_MASTER_KEY = previous;
    }
  });

  test('firstTextPart finds the first trimmed text part', () => {
    expect(firstTextPart('nope')).toBe('');
    expect(firstTextPart([{ type: 'file' }, { type: 'text', text: '  hello  ' }])).toBe('hello');
    expect(firstTextPart([{ type: 'text', text: 42 }])).toBe('');
  });

  test('conversationAutoTitle collapses whitespace and caps at 80 chars', () => {
    expect(conversationAutoTitle([{ type: 'text', text: 'a\n  b\tc' }])).toBe('a b c');
    const long = conversationAutoTitle([{ type: 'text', text: 'x'.repeat(100) }]);
    expect(long.length).toBe(80);
    expect(long.endsWith('…')).toBe(true);
  });

  test('serializeConversation exposes ISO dates and kind', () => {
    const createdAt = new Date('2026-12-27T10:00:00.000Z');
    const updatedAt = new Date('2026-12-27T11:00:00.000Z');
    expect(
      serializeConversation({
        id: 7,
        uuidId: null,
        userId: 'u1',
        workspaceId: '00000000-0000-7000-8000-000000000001',
        title: 'Hi',
        model: null,
        kind: 'assistant',
        agentId: null,
        lastSeq: 9,
        lastReadSeq: 4,
        archivedAt: null,
        deletedAt: null,
        createdAt,
        updatedAt,
      }),
    ).toEqual({
      id: 7,
      title: 'Hi',
      model: null,
      kind: 'assistant',
      agentId: null,
      lastSeq: 9,
      lastReadSeq: 4,
      unreadCount: 5,
      archivedAt: null,
      deletedAt: null,
      createdAt: '2026-12-27T10:00:00.000Z',
      updatedAt: '2026-12-27T11:00:00.000Z',
    });
  });
});
