import { describe, expect, test } from 'bun:test';
import { reconcileSettingsValues } from '../../../packages/lib/src/settings/reconcile-settings-values';
import { mergeWithDefaults } from '../../../packages/lib/src/settings-values';

/**
 * Book #1920 smoke shard 0, layout-concurrency: Maximum update depth
 * exceeded in the second context. applySettings rebuilt the merged
 * record on every call (fresh pinnedPanels array, fresh seeded
 * profileState object) and notified subscribers even when nothing
 * changed, so effects keyed on object settings re-ran setState on
 * each sync apply. Reconciling must keep previous identities for
 * unchanged values and report a fully unchanged record.
 */
describe('reconcileSettingsValues', () => {
  test('unchanged record keeps every identity and reports unchanged', () => {
    const pinned = ['files', 'git'];
    const profileState = { activeProfileId: 'dockflow', settingsByProfile: { a: { x: 1 } } };
    const previous = {
      'general.pinnedPanels': pinned,
      'appearance.profileState': profileState,
      'appearance.theme': 'dark',
    };
    // Same values, fresh objects, different key order (server copy).
    const next = {
      'appearance.theme': 'dark',
      'appearance.profileState': {
        settingsByProfile: { a: { x: 1 } },
        activeProfileId: 'dockflow',
      },
      'general.pinnedPanels': ['files', 'git'],
    };
    const { values, unchanged } = reconcileSettingsValues(previous, next);
    expect(unchanged).toBe(true);
    expect(values['general.pinnedPanels']).toBe(pinned);
    expect(values['appearance.profileState']).toBe(profileState);
  });

  test('changed key reports changed and keeps other identities', () => {
    const shellLayout = { regions: { sidebar: [] } };
    const previous = { 'general.shellLayout': shellLayout, 'appearance.theme': 'dark' };
    const next = {
      'general.shellLayout': { regions: { sidebar: [] } },
      'appearance.theme': 'light',
    };
    const { values, unchanged } = reconcileSettingsValues(previous, next);
    expect(unchanged).toBe(false);
    expect(values['general.shellLayout']).toBe(shellLayout);
    expect(values['appearance.theme']).toBe('light');
  });

  test('re-merging the same record reconciles to unchanged', () => {
    // mergeWithDefaults itself churns identities (fresh pinnedPanels
    // array, fresh seeded profileState) on every call; reconciling
    // the second merge against the first must report no change and
    // keep the first merge's object identities.
    const input = {
      'general.pinnedPanels': ['files', 'git'],
      'appearance.profileState': {
        activeProfileId: null,
        stack: [],
        base: {},
        settingsByProfile: {},
      },
    };
    const first = mergeWithDefaults(input);
    const second = mergeWithDefaults(input);
    expect(second['general.pinnedPanels']).not.toBe(first['general.pinnedPanels']);
    const { values, unchanged } = reconcileSettingsValues(first, second);
    expect(unchanged).toBe(true);
    expect(values['general.pinnedPanels']).toBe(first['general.pinnedPanels']);
    expect(values['appearance.profileState']).toBe(first['appearance.profileState']);
  });

  test('added or removed keys report changed', () => {
    expect(reconcileSettingsValues({ a: 1 }, { a: 1, b: 2 }).unchanged).toBe(false);
    expect(reconcileSettingsValues({ a: 1, b: 2 }, { a: 1 }).unchanged).toBe(false);
  });
});
