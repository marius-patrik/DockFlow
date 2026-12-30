import { describe, expect, test } from 'bun:test';
import { parsePersistedAttachments } from '../../../packages/client/src/lib/agent-attachments/parse-persisted-attachments';
import { readPersistedAttachments } from '../../../packages/client/src/lib/agent-attachments/read-persisted-attachments';
import { writePersistedAttachments } from '../../../packages/client/src/lib/agent-attachments/write-persisted-attachments';
import { codeBlockRunCommand } from '../../../packages/client/src/lib/panel-ux/code-block-run-command';
import { conversationMarkdown } from '../../../packages/client/src/lib/panel-ux/conversation-markdown';
import { formatUsageLabel } from '../../../packages/client/src/lib/panel-ux/format-usage-label';
import { permissionDecisionRecord } from '../../../packages/client/src/lib/panel-ux/permission-decision-record';
import { agentMessageMetadata } from '../../../packages/server/src/agent/agent-message-metadata';

describe('Agent panel UX completion (PLAN row 39)', () => {
  test('usage label shows model, tokens and reported cost', () => {
    expect(
      formatUsageLabel(
        { model: 'gpt-x', usage: { inputTokens: 1200, outputTokens: 300 }, cost: 0.0123 },
        'en',
      ),
    ).toBe('gpt-x · 1,200 in · 300 out · $0.0123');
    expect(formatUsageLabel({ usage: { totalTokens: 42 } }, 'en')).toBe('42 tokens');
    expect(formatUsageLabel({ model: 'gpt-x' }, 'en')).toBeNull();
    expect(formatUsageLabel('junk', 'en')).toBeNull();
  });

  test('server metadata carries usage and only reported cost', () => {
    expect(
      agentMessageMetadata({
        model: 'gpt-x',
        totalUsage: { inputTokens: 10, outputTokens: 5 },
        providerMetadata: { litellm: { cost: 0.001, currency: 'USD' } },
      }),
    ).toEqual({
      model: 'gpt-x',
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      cost: 0.001,
      currency: 'USD',
    });
    expect(agentMessageMetadata({ model: 'gpt-x', totalUsage: { totalTokens: 3 } })).toEqual({
      model: 'gpt-x',
      usage: { totalTokens: 3 },
    });
  });

  test('code-block run command names interpreter and exact snippet', () => {
    expect(codeBlockRunCommand('python', '.dockflow/snippets/agent-code.py')).toBe(
      "python3 '.dockflow/snippets/agent-code.py'",
    );
    expect(codeBlockRunCommand('bash', "a'b.sh")).toBe("bash 'a'\\''b.sh'");
    expect(codeBlockRunCommand('json', 'x.json')).toBeNull();
    expect(codeBlockRunCommand(undefined, 'x')).toBeNull();
  });

  test('permission decision record keeps action, scope and time', () => {
    const record = permissionDecisionRecord({
      title: 'Run rm -rf build',
      rawInput: { command: 'rm -rf build' },
      optionName: 'Always allow',
      optionKind: 'allow_always',
      cancelled: false,
      decidedAt: new Date('2026-12-29T00:00:00.000Z'),
    });
    expect(record).toEqual({
      title: 'Run rm -rf build',
      choice: 'Always allow',
      scope: 'allow-always',
      remembered: true,
      cancelled: false,
      decidedAt: '2026-12-29T00:00:00.000Z',
      rawInput: '{"command":"rm -rf build"}',
    });
    expect(
      permissionDecisionRecord({
        title: 'Edit file',
        cancelled: true,
        decidedAt: new Date('2026-12-29T00:00:00.000Z'),
      }).choice,
    ).toBe('Cancelled');
  });

  test('export carries permission audit and usage lines', () => {
    const markdown = conversationMarkdown('Chat', [
      {
        role: 'assistant',
        parts: [
          { type: 'text', text: 'Done.' },
          {
            type: 'acp-permission',
            decision: {
              title: 'Run tests',
              choice: 'Allow once',
              scope: 'allow-once',
              cancelled: false,
              decidedAt: '2026-12-29T00:00:00.000Z',
            },
          },
          {
            type: 'data-usage',
            data: { model: 'gpt-x', usage: { inputTokens: 10, outputTokens: 5 }, cost: 0.001 },
          },
        ],
      },
    ]);
    expect(markdown).toContain('[Permission: Run tests — Allow once (allow-once)');
    expect(markdown).toContain('[Usage: gpt-x · 10 in · 5 out · $0.001]');
  });

  test('attachments persist per conversation and clear on send', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    };
    const attachment = {
      name: 'notes.txt',
      mediaType: 'text/plain',
      url: 'data:text/plain;base64,aGk=',
      size: 2,
    };
    writePersistedAttachments('agent:1', [attachment], storage, 1_000);
    expect(readPersistedAttachments('agent:1', storage, 2_000)).toEqual([attachment]);
    expect(readPersistedAttachments('agent:2', storage, 2_000)).toEqual([]);
    writePersistedAttachments('agent:1', [], storage, 3_000);
    expect(readPersistedAttachments('agent:1', storage, 3_000)).toEqual([]);
  });

  test('persisted attachments parse defensively and expire', () => {
    const now = 10 * 24 * 60 * 60 * 1000;
    const parsed = parsePersistedAttachments(
      {
        'agent:1': {
          updatedAt: now,
          attachments: [
            { name: 'a.png', mediaType: 'image/png', url: 'data:image/png;base64,AA==', size: 1 },
            { name: 'evil', mediaType: 'text/html', url: 'https://example.com/x', size: 1 },
            'junk',
          ],
        },
        'agent:old': {
          updatedAt: 0,
          attachments: [{ name: 'old.txt', mediaType: 'text/plain', url: 'data:,old', size: 3 }],
        },
      },
      now,
    );
    expect(Object.keys(parsed)).toEqual(['agent:1']);
    expect(parsed['agent:1']?.attachments).toHaveLength(1);
  });
});
