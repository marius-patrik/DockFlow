import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { setCurrentAccount as setLibCurrentAccount } from '@dockflow/lib/account-epoch';
import { setCurrentAccount as setClientCurrentAccount } from '../../../packages/client/src/lib/set-current-account';

// Two account-identity copies exist (client + @dockflow/lib); the
// settings-history store reads the lib copy, so sign-in stamps
// both, exactly as the app shell does (account-scoped-mirror).
function setCurrentAccount(userId: string | null): void {
  setClientCurrentAccount(userId);
  setLibCurrentAccount(userId);
}

import { extractProfileBase } from '../../../packages/client/src/lib/settings-history/extract-profile-base';
import { parseSettingsHistory } from '../../../packages/client/src/lib/settings-history/parse-settings-history';
import { recordSettingsChanges } from '../../../packages/client/src/lib/settings-history/record-settings-changes';
import { resolveWinningLayer } from '../../../packages/client/src/lib/settings-history/resolve-winning-layer';
import {
  loadSettingsHistory,
  recordSettingsHistory,
} from '../../../packages/lib/src/settings-history/settings-history-store';

describe('settings history', () => {
  const store = new Map<string, string>();
  const globalRef = globalThis as Record<string, unknown>;
  let previous: unknown;

  beforeEach(() => {
    store.clear();
    previous = globalRef.localStorage;
    globalRef.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    };
    setCurrentAccount('alice');
  });

  afterEach(() => {
    globalRef.localStorage = previous;
    setCurrentAccount(null);
  });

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
        layer: 'user',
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

  test('store round-trips through the scoped mirror, isolated per account', () => {
    recordSettingsHistory({ a: 1 }, { a: 2 }, 'app', 't1');
    expect([...store.keys()]).toEqual(['dockflow-settings-history-v1:alice']);
    expect(loadSettingsHistory()).toEqual([
      { key: 'a', before: 1, after: 2, at: 't1', source: 'app', layer: 'user' },
    ]);
    setCurrentAccount('bob');
    expect(loadSettingsHistory()).toEqual([]);
    setCurrentAccount('alice');
    expect(loadSettingsHistory()).toHaveLength(1);
  });
  test('layer attribution names the winning layer: default, profile, or user', () => {
    const context = {
      defaults: { 'appearance.density': 'comfortable', 'editor.fontSize': 13 },
      profileBase: { 'appearance.density': 'compact' },
    };
    expect(resolveWinningLayer('appearance.density', 'compact', context)).toBe('profile');
    expect(resolveWinningLayer('appearance.density', 'comfortable', context)).toBe('user');
    expect(resolveWinningLayer('appearance.density', 'spacious', context)).toBe('user');
    expect(resolveWinningLayer('editor.fontSize', 13, context)).toBe('default');
    expect(resolveWinningLayer('editor.fontSize', 15, context)).toBe('user');
  });

  test('recorded entries carry the layer, coalescing re-attributes, profile state never records', () => {
    const context = {
      defaults: { 'appearance.density': 'comfortable' },
      profileBase: { 'appearance.density': 'compact' },
    };
    let history = recordSettingsChanges(
      [],
      { 'appearance.density': 'compact', 'appearance.profileState': { base: {} } },
      { 'appearance.density': 'spacious', 'appearance.profileState': { base: { x: 1 } } },
      't1',
      'preferences',
      context,
    );
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ key: 'appearance.density', layer: 'user' });
    history = recordSettingsChanges(
      history,
      { 'appearance.density': 'spacious' },
      { 'appearance.density': 'compact' },
      't2',
      'preferences',
      context,
    );
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ before: 'compact', after: 'compact', layer: 'profile' });
  });

  test('store attributes from the record profile base and legacy entries keep no layer', () => {
    const profileState = { base: { 'appearance.density': 'compact' } };
    recordSettingsHistory(
      { 'appearance.density': 'spacious', 'appearance.profileState': profileState },
      { 'appearance.density': 'compact', 'appearance.profileState': profileState },
      'app',
      't1',
    );
    expect(loadSettingsHistory()[0]).toMatchObject({ layer: 'profile' });
    expect(extractProfileBase({ 'appearance.profileState': profileState })).toEqual({
      'appearance.density': 'compact',
    });
    expect(extractProfileBase({ 'appearance.profileState': 'junk' })).toEqual({});
    // Legacy entries predate before/after/layer: they parse through
    // with those fields absent (undefined), never invented.
    expect(parseSettingsHistory('[{"key":"a","at":"t","source":"app","layer":"bogus"}]')).toEqual([
      { key: 'a', at: 't', source: 'app', before: undefined, after: undefined },
    ]);
    expect(parseSettingsHistory('[{"key":"a","at":"t","source":"app"}]')).toEqual([
      { key: 'a', at: 't', source: 'app', before: undefined, after: undefined },
    ]);
  });
});
