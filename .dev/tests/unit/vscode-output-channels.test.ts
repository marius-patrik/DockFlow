import { describe, expect, test } from 'bun:test';
import {
  formatLogLine,
  normalizeOutputChannel,
  planOutputChannelSurface,
} from '@/lib/vscode-output-channels';

const GIT = { extensionId: 'vscode.git', name: 'Git' };
const LOG = { extensionId: 'acme.tool', name: 'Acme Log', log: true, logLevel: 'warning' };
const GIT_KEY = 'vscode.git:Git';
const LOG_KEY = 'acme.tool:Acme Log';

describe('vscode output channels', () => {
  test('normalise: valid, trimmed, defaults', () => {
    const result = normalizeOutputChannel({ extensionId: 'a.b', name: '  X  ' });
    expect('channel' in result && result.channel.key).toBe('a.b:X');
    expect('channel' in result && result.channel.logLevel).toBe('info');
    expect('channel' in result && result.channel.log).toBe(false);
  });

  test('normalise: refusals by name', () => {
    const codes = [
      normalizeOutputChannel(null),
      normalizeOutputChannel({ extensionId: 'nodot', name: 'X' }),
      normalizeOutputChannel({ extensionId: 'a.b', name: '   ' }),
      normalizeOutputChannel({ extensionId: 'a.b', name: 'X', languageId: 'bad id!' }),
      normalizeOutputChannel({ extensionId: 'a.b', name: 'X', logLevel: 'loud' }),
    ].map((r) => ('refusal' in r ? r.refusal.code : 'ok'));
    expect(codes).toEqual([
      'invalid-payload',
      'invalid-extension-id',
      'invalid-name',
      'invalid-language-id',
      'invalid-log-level',
    ]);
  });

  test('duplicate channel refused, first kept', () => {
    const surface = planOutputChannelSurface({ channels: [GIT, GIT] });
    expect(surface.channels).toHaveLength(1);
    expect(surface.refusals.map((r) => r.code)).toEqual(['duplicate-channel']);
  });

  test('append continues tail line, appendLine terminates, replace/clear', () => {
    const surface = planOutputChannelSurface({
      channels: [GIT],
      operations: [
        { type: 'append', key: GIT_KEY, text: 'hel' },
        { type: 'append', key: GIT_KEY, text: 'lo\nwor' },
        { type: 'appendLine', key: GIT_KEY, text: 'ld' },
        { type: 'append', key: GIT_KEY, text: 'again' },
      ],
    });
    expect(surface.view.lines).toEqual(['hello', 'world', 'again']);
    const cleared = planOutputChannelSurface({
      channels: [GIT],
      operations: [
        { type: 'appendLine', key: GIT_KEY, text: 'x' },
        { type: 'replace', key: GIT_KEY, text: 'a\r\nb\n' },
        { type: 'clear', key: GIT_KEY },
        { type: 'appendLine', key: GIT_KEY, text: 'y' },
      ],
    });
    expect(cleared.view.lines).toEqual(['y']);
  });

  test('log channel: level filter, formatting, setLogLevel, plain refusal', () => {
    expect(formatLogLine('info', 'hi', '2026-12-30T11:00:00.000Z')).toBe(
      '2026-12-30 11:00:00.000 [info] hi',
    );
    const surface = planOutputChannelSurface({
      channels: [GIT, LOG],
      operations: [
        {
          type: 'log',
          key: LOG_KEY,
          level: 'info',
          message: 'dropped',
          at: '2026-12-30T11:00:00.000Z',
        },
        {
          type: 'log',
          key: LOG_KEY,
          level: 'error',
          message: 'boom',
          at: '2026-12-30T11:00:01.000Z',
        },
        { type: 'log', key: GIT_KEY, level: 'error', message: 'nope' },
        { type: 'setLogLevel', key: LOG_KEY, level: 'trace' },
        {
          type: 'log',
          key: LOG_KEY,
          level: 'debug',
          message: 'now kept',
          at: '2026-12-30T11:00:02.000Z',
        },
        { type: 'setLogLevel', key: GIT_KEY, level: 'trace' },
      ],
      view: { key: LOG_KEY },
    });
    expect(surface.view.lines).toEqual([
      '2026-12-30 11:00:01.000 [error] boom',
      '2026-12-30 11:00:02.000 [debug] now kept',
    ]);
    const log = surface.channels.find((c) => c.key === LOG_KEY);
    expect(log?.filteredEntries).toBe(1);
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'level-on-plain-channel',
      'level-on-plain-channel',
    ]);
  });

  test('show/hide/dispose: active, preserveFocus, dispose terminal, picker', () => {
    const surface = planOutputChannelSurface({
      channels: [GIT, LOG],
      operations: [
        { type: 'appendLine', key: GIT_KEY, text: 'g' },
        { type: 'show', key: LOG_KEY, preserveFocus: true },
        { type: 'show', key: GIT_KEY },
      ],
    });
    expect(surface.activeKey).toBe(GIT_KEY);
    expect(surface.preserveFocus).toBe(false);
    expect(surface.picker.map((p) => p.key)).toEqual([GIT_KEY, LOG_KEY]);

    const disposed = planOutputChannelSurface({
      channels: [GIT, LOG],
      operations: [
        { type: 'show', key: GIT_KEY },
        { type: 'dispose', key: GIT_KEY },
        { type: 'appendLine', key: GIT_KEY, text: 'late' },
        { type: 'appendLine', key: 'no.such:Chan', text: 'x' },
      ],
    });
    expect(disposed.activeKey).toBeNull();
    expect(disposed.picker.map((p) => p.key)).toEqual([LOG_KEY]);
    expect(disposed.refusals.map((r) => r.code)).toEqual(['channel-disposed', 'unknown-channel']);
  });

  test('buffer cap truncates oldest with named count', () => {
    const surface = planOutputChannelSurface({
      channels: [GIT],
      maxLines: 3,
      operations: [1, 2, 3, 4, 5].map((n) => ({
        type: 'appendLine' as const,
        key: GIT_KEY,
        text: `line ${n}`,
      })),
    });
    expect(surface.view.lines).toEqual(['line 3', 'line 4', 'line 5']);
    expect(surface.channels[0]?.truncatedLines).toBe(2);
  });

  test('view: filter, wrap, tail, lock scroll', () => {
    const surface = planOutputChannelSurface({
      channels: [GIT],
      operations: [
        { type: 'appendLine', key: GIT_KEY, text: 'error alpha beta gamma' },
        { type: 'appendLine', key: GIT_KEY, text: 'info quiet' },
        { type: 'appendLine', key: GIT_KEY, text: 'error delta' },
      ],
      view: { filterText: 'ERROR', wrapColumns: 12, lockScroll: true },
    });
    expect(surface.view.filteredOut).toBe(1);
    expect(surface.view.followTail).toBe(false);
    expect(surface.view.lines).toEqual(['error alpha', 'beta gamma', 'error delta']);
    const tail = planOutputChannelSurface({
      channels: [GIT],
      operations: [
        { type: 'appendLine', key: GIT_KEY, text: 'a' },
        { type: 'appendLine', key: GIT_KEY, text: 'b' },
      ],
      view: { tailLines: 1 },
    });
    expect(tail.view.lines).toEqual(['b']);
    expect(tail.view.followTail).toBe(true);
  });
});
