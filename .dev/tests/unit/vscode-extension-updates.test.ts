import { describe, expect, test } from 'bun:test';
import {
  clearIgnoredExtensionUpdate,
  compareExtensionVersions,
  ignoreExtensionUpdate,
  planExtensionUpdates,
} from '@/lib/vscode-extension-updates';

const CANDIDATES = [
  { id: 'Pub.Alpha', installedVersion: '1.0.0', latestStableVersion: '1.1.0' },
  { id: 'pub.beta', installedVersion: '2.0.0', latestStableVersion: '2.0.0' },
  {
    id: 'pub.gamma',
    installedVersion: '1.0.0',
    latestStableVersion: '1.2.0',
    enabled: false,
  },
  { id: 'pub.delta', installedVersion: '3.0.0', latestStableVersion: '3.1.0', builtin: true },
];

describe('extension version comparison', () => {
  test('core, pre-release precedence and build metadata', () => {
    expect(compareExtensionVersions('1.0.0', '1.0.1')).toBe(-1);
    expect(compareExtensionVersions('2.0.0', '1.9.9')).toBe(1);
    expect(compareExtensionVersions('1.0.0-alpha', '1.0.0')).toBe(-1);
    expect(compareExtensionVersions('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1);
    expect(compareExtensionVersions('1.0.0-alpha.1', '1.0.0-alpha.beta')).toBe(-1);
    expect(compareExtensionVersions('1.0.0-beta.2', '1.0.0-beta.11')).toBe(-1);
    expect(compareExtensionVersions('1.0.0-rc.1', '1.0.0-beta.11')).toBe(1);
    expect(compareExtensionVersions('1.0.0+build.5', '1.0.0')).toBe(0);
    expect(compareExtensionVersions('1.0', '1.0.0')).toBeUndefined();
    expect(compareExtensionVersions('v1.0.0', '1.0.0')).toBeUndefined();
  });
});

describe('extension update planning', () => {
  test('autoUpdate all: enabled and disabled update, builtin and current stay', () => {
    const plan = planExtensionUpdates(CANDIDATES, { autoUpdate: 'true' });
    expect(plan.autoUpdate).toBe('true');
    expect(plan.autoUpdateIds).toEqual(['pub.alpha', 'pub.gamma']);
    expect(plan.updateAllIds).toEqual(['pub.alpha', 'pub.gamma']);
    expect(plan.badgeCount).toBe(2);
    expect(plan.entries.map((entry) => [entry.id, entry.decision, entry.reason])).toEqual([
      ['pub.alpha', 'auto-update', 'auto-update-enabled'],
      ['pub.beta', 'up-to-date', 'installed-newer-or-equal'],
      ['pub.gamma', 'auto-update', 'auto-update-enabled'],
      ['pub.delta', 'builtin', 'updates-with-product'],
    ]);
    expect(plan.issues).toEqual([]);
  });

  test('onlyEnabledExtensions: disabled waits for manual Update All', () => {
    const plan = planExtensionUpdates(CANDIDATES, { autoUpdate: 'onlyEnabledExtensions' });
    expect(plan.autoUpdateIds).toEqual(['pub.alpha']);
    expect(plan.updateAllIds).toEqual(['pub.alpha', 'pub.gamma']);
    expect(plan.entries.find((entry) => entry.id === 'pub.gamma')).toMatchObject({
      decision: 'manual-update',
      reason: 'disabled-extension',
      targetVersion: '1.2.0',
    });
  });

  test('autoUpdate off (and boolean false): everything manual, badge still counts', () => {
    for (const autoUpdate of ['false', false]) {
      const plan = planExtensionUpdates(CANDIDATES, { autoUpdate });
      expect(plan.autoUpdate).toBe('false');
      expect(plan.autoUpdateIds).toEqual([]);
      expect(plan.updateAllIds).toEqual(['pub.alpha', 'pub.gamma']);
      expect(plan.badgeCount).toBe(2);
    }
  });

  test('ignored version suppresses that release; a newer one is offered again', () => {
    const ignored = planExtensionUpdates(CANDIDATES, {
      autoUpdate: 'true',
      ignoredVersions: { 'pub.alpha': '1.1.0' },
    });
    expect(ignored.ignoredIds).toEqual(['pub.alpha']);
    expect(ignored.updateAllIds).toEqual(['pub.gamma']);
    expect(ignored.badgeCount).toBe(1);

    const newer = planExtensionUpdates(
      [{ id: 'pub.alpha', installedVersion: '1.0.0', latestStableVersion: '1.2.0' }],
      { autoUpdate: 'true', ignoredVersions: { 'pub.alpha': '1.1.0' } },
    );
    expect(newer.autoUpdateIds).toEqual(['pub.alpha']);
    expect(newer.entries[0]).toMatchObject({ targetVersion: '1.2.0', decision: 'auto-update' });
  });

  test('pre-release only when opted in; newest channel wins; never downgrades', () => {
    const base = {
      id: 'pub.pre',
      installedVersion: '1.0.0',
      latestStableVersion: '1.1.0',
      latestPrereleaseVersion: '1.2.0-beta.1',
    };
    const stable = planExtensionUpdates([base], { autoUpdate: 'true' });
    expect(stable.entries[0]).toMatchObject({ targetVersion: '1.1.0', targetPrerelease: false });

    const optedIn = planExtensionUpdates([{ ...base, prereleaseOptIn: true }], {
      autoUpdate: 'true',
    });
    expect(optedIn.entries[0]).toMatchObject({
      targetVersion: '1.2.0-beta.1',
      targetPrerelease: true,
    });

    const ahead = planExtensionUpdates(
      [{ ...base, installedVersion: '1.3.0', prereleaseOptIn: true }],
      { autoUpdate: 'true' },
    );
    expect(ahead.entries[0]).toMatchObject({
      decision: 'up-to-date',
      reason: 'installed-newer-or-equal',
    });
    expect(ahead.updateAllIds).toEqual([]);
  });

  test('no latest known is up-to-date with a named reason', () => {
    const plan = planExtensionUpdates([{ id: 'pub.solo', installedVersion: '0.1.0' }]);
    expect(plan.entries[0]).toMatchObject({ decision: 'up-to-date', reason: 'no-latest-known' });
    expect(plan.badgeCount).toBe(0);
  });

  test('malformed id, version and duplicates are named and blocked', () => {
    const plan = planExtensionUpdates(
      [
        { id: 'not-an-id', installedVersion: '1.0.0', latestStableVersion: '2.0.0' },
        { id: 'pub.bad', installedVersion: '1.0', latestStableVersion: '2.0.0' },
        { id: 'pub.good', installedVersion: '1.0.0', latestStableVersion: '2.0.0' },
        { id: 'PUB.GOOD', installedVersion: '1.0.0', latestStableVersion: '2.0.0' },
      ],
      { autoUpdate: 'true' },
    );
    expect(plan.issues.map((issue) => issue.code)).toEqual([
      'invalid-id',
      'invalid-version',
      'duplicate-id',
    ]);
    expect(plan.entries.map((entry) => entry.decision)).toEqual([
      'blocked',
      'blocked',
      'auto-update',
      'blocked',
    ]);
    expect(plan.updateAllIds).toEqual(['pub.good']);
  });
});

describe('ignore update state', () => {
  test('ignore normalises the id, replaces, and clear removes idempotently', () => {
    const first = ignoreExtensionUpdate({}, 'Pub.Alpha', '1.1.0');
    expect(first).toEqual({ ignoredVersions: { 'pub.alpha': '1.1.0' }, issues: [] });
    const replaced = ignoreExtensionUpdate(first.ignoredVersions, 'pub.alpha', '1.2.0');
    expect(replaced.ignoredVersions).toEqual({ 'pub.alpha': '1.2.0' });
    expect(clearIgnoredExtensionUpdate(replaced.ignoredVersions, 'PUB.ALPHA')).toEqual({});
    expect(clearIgnoredExtensionUpdate({}, 'pub.alpha')).toEqual({});
  });

  test('malformed ignore input is a named issue and changes nothing', () => {
    const state = { 'pub.alpha': '1.1.0' };
    expect(ignoreExtensionUpdate(state, 'nope', '1.2.0').issues[0]?.code).toBe('invalid-id');
    expect(ignoreExtensionUpdate(state, 'pub.alpha', 'latest').issues[0]?.code).toBe(
      'invalid-version',
    );
    expect(ignoreExtensionUpdate(state, 'nope', '1.2.0').ignoredVersions).toEqual(state);
  });
});
