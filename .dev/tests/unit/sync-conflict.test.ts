import { describe, expect, test } from 'bun:test';
import {
  clearSettingsServerUpdatedAt,
  noteSettingsServerVersion,
  settingsServerVersion,
} from '../../../packages/client/src/lib/settings-save-queue';
import { diffSettingsRecords } from '../../../packages/client/src/lib/sync-conflict/diff-settings-records';
import {
  clearPendingSyncConflict,
  pendingSyncConflict,
} from '../../../packages/client/src/lib/sync-conflict/pending-sync-conflict';
import { saveLayoutWithConflictChoice } from '../../../packages/client/src/lib/sync-conflict/save-layout-with-conflict-choice';
import { saveSettingsWithConflictChoice } from '../../../packages/client/src/lib/sync-conflict/save-settings-with-conflict-choice';
import { summariseSettingValue } from '../../../packages/client/src/lib/sync-conflict/summarise-setting-value';

const conflictError = () =>
  Object.assign(new Error('Record changed since base'), { data: { code: 'CONFLICT' } });

describe('diffSettingsRecords', () => {
  test('lists exactly the disagreeing keys, sorted, with both values', () => {
    const entries = diffSettingsRecords(
      { 'b.theme': 'dark', 'a.font': 14, 'c.onlyLocal': true },
      { 'b.theme': 'light', 'a.font': 14, 'd.onlyServer': 'x' },
    );
    expect(entries).toEqual([
      { key: 'b.theme', local: 'dark', server: 'light' },
      { key: 'c.onlyLocal', local: true, server: undefined },
      { key: 'd.onlyServer', local: undefined, server: 'x' },
    ]);
  });

  test('object key order inside values reads as agreement', () => {
    expect(diffSettingsRecords({ k: { a: 1, b: [1, 2] } }, { k: { b: [1, 2], a: 1 } })).toEqual([]);
  });
});

describe('summariseSettingValue', () => {
  test('scalars verbatim, containers by size, long strings truncated', () => {
    expect(summariseSettingValue('dark')).toBe('dark');
    expect(summariseSettingValue(14)).toBe('14');
    expect(summariseSettingValue([1, 2, 3])).toBe('[3]');
    expect(summariseSettingValue({ a: 1, b: 2 })).toBe('{2}');
    expect(summariseSettingValue('x'.repeat(60))).toHaveLength(48);
    expect(summariseSettingValue(undefined)).toBe('—');
  });
});

describe('saveSettingsWithConflictChoice', () => {
  test('clean save reports saved with the new base', async () => {
    const outcome = await saveSettingsWithConflictChoice(
      async () => ({ updatedAt: 't2' }),
      async () => ({ data: {}, updatedAt: 't1' }),
      { a: 1 },
      't1',
    );
    expect(outcome).toEqual({ updatedAt: 't2', version: null, outcome: 'saved' });
  });

  test('conflict with identical server copy adopts its base as already-synced', async () => {
    clearPendingSyncConflict();
    const outcome = await saveSettingsWithConflictChoice(
      async () => {
        throw conflictError();
      },
      async () => ({ data: { a: 1 }, updatedAt: 't9' }),
      { a: 1 },
      't1',
    );
    expect(outcome).toEqual({ updatedAt: 't9', version: null, outcome: 'already-synced' });
    expect(pendingSyncConflict()).toBeNull();
  });

  test('genuine conflict records the exact diff for the choice dialog and rethrows', async () => {
    clearPendingSyncConflict();
    await expect(
      saveSettingsWithConflictChoice(
        async () => {
          throw conflictError();
        },
        async () => ({ data: { a: 2, b: 'server' }, updatedAt: 't9' }),
        { a: 1 },
        't1',
      ),
    ).rejects.toThrow('Record changed');
    const pending = pendingSyncConflict();
    expect(pending?.serverUpdatedAt).toBe('t9');
    expect(pending?.entries).toEqual([
      { key: 'a', local: 1, server: 2 },
      { key: 'b', local: undefined, server: 'server' },
    ]);
    clearPendingSyncConflict();
  });

  test('conflict-as-data records the exact diff without a refetch and throws a local error', async () => {
    clearPendingSyncConflict();
    let fetched = false;
    await expect(
      saveSettingsWithConflictChoice(
        async () => ({
          updatedAt: 't9',
          version: 7,
          conflict: { data: { a: 2, b: 'server' }, updatedAt: 't9', version: 7 },
        }),
        async () => {
          fetched = true;
          return { data: { a: 2, b: 'server' }, updatedAt: 't9', version: 7 };
        },
        { a: 1 },
        't1',
        2,
      ),
    ).rejects.toThrow('Settings sync conflict: server settings changed since base');
    expect(fetched).toBe(false);
    const pending = pendingSyncConflict();
    expect(pending?.kind).toBe('settings');
    expect(pending?.server).toEqual({ a: 2, b: 'server' });
    expect(pending?.serverUpdatedAt).toBe('t9');
    expect(pending?.serverVersion).toBe(7);
    expect(pending?.entries).toEqual([
      { key: 'a', local: 1, server: 2 },
      { key: 'b', local: undefined, server: 'server' },
    ]);
    clearPendingSyncConflict();
  });

  test('conflict-as-data with identical server copy adopts its base as already-synced', async () => {
    clearPendingSyncConflict();
    let fetched = false;
    const outcome = await saveSettingsWithConflictChoice(
      async () => ({
        updatedAt: 't9',
        version: 7,
        conflict: { data: { a: 1 }, updatedAt: 't9', version: 7 },
      }),
      async () => {
        fetched = true;
        return { data: { a: 1 }, updatedAt: 't9', version: 7 };
      },
      { a: 1 },
      't1',
      2,
    );
    expect(outcome).toEqual({ updatedAt: 't9', version: 7, outcome: 'already-synced' });
    expect(fetched).toBe(false);
    expect(pendingSyncConflict()).toBeNull();
  });

  test('clean save answering conflict null reports saved with the new base', async () => {
    const outcome = await saveSettingsWithConflictChoice(
      async () => ({ updatedAt: 't2', version: 4, conflict: null }),
      async () => ({ data: {}, updatedAt: 't1', version: 3 }),
      { a: 1 },
      't1',
      3,
    );
    expect(outcome).toEqual({ updatedAt: 't2', version: 4, outcome: 'saved' });
  });

  test('non-conflict failure propagates without recording a choice', async () => {
    clearPendingSyncConflict();
    await expect(
      saveSettingsWithConflictChoice(
        async () => {
          throw new Error('offline');
        },
        async () => ({ data: { a: 2 }, updatedAt: 't9' }),
        { a: 1 },
        't1',
      ),
    ).rejects.toThrow('offline');
    expect(pendingSyncConflict()).toBeNull();
  });
});

describe('record-version baseVersion adoption (§10)', () => {
  test('settings save sends baseVersion; returned version is stored and sent on the next save', async () => {
    clearSettingsServerUpdatedAt();
    noteSettingsServerVersion(3);
    const sent: (number | undefined)[] = [];
    let serverVersion = 3;
    const save = async (_baseUpdatedAt: string | undefined, baseVersion: number | undefined) => {
      sent.push(baseVersion);
      serverVersion += 1;
      return { updatedAt: `t${serverVersion}`, version: serverVersion };
    };
    const fetchServer = async () => ({ data: {}, updatedAt: 't3', version: serverVersion });
    const first = await saveSettingsWithConflictChoice(
      save,
      fetchServer,
      { a: 1 },
      't3',
      settingsServerVersion(),
    );
    noteSettingsServerVersion(first.version);
    expect(settingsServerVersion()).toBe(4);
    const second = await saveSettingsWithConflictChoice(
      save,
      fetchServer,
      { a: 2 },
      first.updatedAt,
      settingsServerVersion(),
    );
    noteSettingsServerVersion(second.version);
    expect(sent).toEqual([3, 4]);
    expect(settingsServerVersion()).toBe(5);
    clearSettingsServerUpdatedAt();
  });

  test('unknown version sends no baseVersion, keeping the timestamp-base fallback', async () => {
    const sent: [string | undefined, number | undefined][] = [];
    const outcome = await saveSettingsWithConflictChoice(
      async (baseUpdatedAt, baseVersion) => {
        sent.push([baseUpdatedAt, baseVersion]);
        return { updatedAt: 't2', version: 1 };
      },
      async () => ({ data: {}, updatedAt: 't1', version: null }),
      { a: 1 },
      't1',
      undefined,
    );
    expect(sent).toEqual([['t1', undefined]]);
    expect(outcome.version).toBe(1);
  });

  test('stale settings baseVersion conflicts, refetch carries server version into the choice', async () => {
    clearPendingSyncConflict();
    await expect(
      saveSettingsWithConflictChoice(
        async () => {
          throw conflictError();
        },
        async () => ({ data: { a: 2 }, updatedAt: 't9', version: 7 }),
        { a: 1 },
        't1',
        2,
      ),
    ).rejects.toThrow('Record changed');
    expect(pendingSyncConflict()?.serverVersion).toBe(7);
    expect(pendingSyncConflict()?.serverUpdatedAt).toBe('t9');
    clearPendingSyncConflict();
  });

  test('layout save sends baseVersion and stores the returned version for the next save', async () => {
    const sent: (number | undefined)[] = [];
    let known: number | undefined = 5;
    const save = async (_baseUpdatedAt: string | undefined, baseVersion: number | undefined) => {
      sent.push(baseVersion);
      return { updatedAt: 't6', version: (baseVersion ?? 0) + 1, conflict: null };
    };
    const fetchServer = async () => ({ data: {}, updatedAt: 't5', version: known ?? null });
    const first = await saveLayoutWithConflictChoice(save, fetchServer, { x: 1 }, 't5', known);
    known = first.version ?? known;
    await saveLayoutWithConflictChoice(save, fetchServer, { x: 2 }, first.updatedAt, known);
    expect(sent).toEqual([5, 6]);
  });

  test('stale layout baseVersion returns merge conflict; server version reaches the choice', async () => {
    clearPendingSyncConflict();
    await expect(
      saveLayoutWithConflictChoice(
        async () => ({
          updatedAt: 't9',
          version: 8,
          conflict: { data: { x: 2 }, updatedAt: 't9', version: 8 },
        }),
        async () => ({ data: { x: 2 }, updatedAt: 't9', version: 8 }),
        { x: 1 },
        't1',
        3,
      ),
    ).rejects.toThrow('Layout sync conflict');
    expect(pendingSyncConflict()?.kind).toBe('layout');
    expect(pendingSyncConflict()?.serverVersion).toBe(8);
    clearPendingSyncConflict();
  });

  test('layout conflict with identical server copy adopts its version as already-synced', async () => {
    clearPendingSyncConflict();
    const outcome = await saveLayoutWithConflictChoice(
      async () => ({
        updatedAt: 't9',
        version: 8,
        conflict: { data: { x: 1 }, updatedAt: 't9', version: 8 },
      }),
      async () => ({ data: { x: 1 }, updatedAt: 't9', version: 8 }),
      { x: 1 },
      't1',
      3,
    );
    expect(outcome).toEqual({ updatedAt: 't9', version: 8, outcome: 'already-synced' });
    expect(pendingSyncConflict()).toBeNull();
  });
});
