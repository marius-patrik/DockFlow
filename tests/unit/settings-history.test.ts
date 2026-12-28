import { describe, expect, test } from 'bun:test';
import { parseSettingsHistory } from '../../src/lib/settings-history/parse-settings-history';
import { recordSettingsChanges } from '../../src/lib/settings-history/record-settings-changes';
import {
  loadSettingsHistory,
  recordSettingsHistory,
} from '../../src/lib/settings-history/settings-history-store';

describe('settings history', () => {
  test('records changed keys newest first with before/after and source', () => {
    const history = recordSettingsChanges(
      [],
      { 'general.autosave': true, 'editor.fontSize': 13 },
      { 'general.autosave': false, 'editor.fontSize': 13 },
      '2026-12-28T22:30:00.000Z',
      'preferences',
    );
    expect(history).toEqual([
      {
        key: 'general.autosave',
        before: true,
        after: false,
        at: '2026-12-28T22:30:00.000Z',
        source: 'preferences',
      },
    ]);
  });

  test('consecutive edits of one key coalesce keeping the original before', () => {
    let history = recordSettingsChanges([], { 'ui.scale': 100 }, { 'ui.scale': 110 }, 't1', 'app');
    history = recordSettingsChanges(history, { 'ui.scale': 110 }, { 'ui.scale': 125 }, 't2', 'app');
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ before: 100, after: 125, at: 't2' });
  });

  test('secret-looking keys never record and junk parses away', () => {
    const history = recordSettingsChanges(
      [],
      { 'ai.apiKey': 'a', 'general.theme': 'dark' },
      { 'ai.apiKey': 'b', 'general.theme': 'light' },
      't1',
      'preferences',
    );
    expect(history.map((entry) => entry.key)).toEqual(['general.theme']);
    expect(parseSettingsHistory('not json')).toEqual([]);
    expect(parseSettingsHistory('[{"key":"ai.token","at":"t","source":"app"}]')).toEqual([]);
  });

  test('store round-trips through injected storage', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    recordSettingsHistory({ a: 1 }, { a: 2 }, 'app', storage, 't1');
    expect(loadSettingsHistory(storage)).toEqual([
      { key: 'a', before: 1, after: 2, at: 't1', source: 'app' },
    ]);
  });
});
