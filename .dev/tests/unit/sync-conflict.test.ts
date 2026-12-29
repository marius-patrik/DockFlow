import { describe, expect, test } from 'bun:test';
import { diffSettingsRecords } from '../../../packages/client/src/lib/sync-conflict/diff-settings-records';
import {
  clearPendingSyncConflict,
  pendingSyncConflict,
} from '../../../packages/client/src/lib/sync-conflict/pending-sync-conflict';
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
    expect(outcome).toEqual({ updatedAt: 't2', outcome: 'saved' });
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
    expect(outcome).toEqual({ updatedAt: 't9', outcome: 'already-synced' });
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
