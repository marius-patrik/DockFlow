import { describe, expect, test } from 'bun:test';
import { clearUpdateRollback } from '../../../plugins/remote/functions/native-update/clear-update-rollback';
import { markRollbackOffered } from '../../../plugins/remote/functions/native-update/mark-rollback-offered';
import { readUpdateRollback } from '../../../plugins/remote/functions/native-update/read-update-rollback';
import { recordUpdateRollback } from '../../../plugins/remote/functions/native-update/record-update-rollback';
import { rollbackOffer } from '../../../plugins/remote/functions/native-update/rollback-offer';

function fakeStorage() {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
}

const DAY = 24 * 60 * 60 * 1000;

describe('update rollback path (TODO row 69)', () => {
  test('install records the version being left and the offer links its exact release', () => {
    const storage = fakeStorage();
    const record = recordUpdateRollback('0.1.4120', '0.1.4200', storage, 1_000);
    expect(record).toEqual({
      fromVersion: '0.1.4120',
      toVersion: '0.1.4200',
      recordedAt: 1_000,
      offers: 0,
    });
    expect(readUpdateRollback(storage)).toEqual(record);
    expect(rollbackOffer(record, '0.1.4200', 1_000 + DAY)).toEqual({
      fromVersion: '0.1.4120',
      toVersion: '0.1.4200',
      releaseUrl: 'https://github.com/marius-patrik/DockFlow/releases/tag/v0.1.4120',
    });
  });

  test('offer holds while running past the previous version inside the window', () => {
    const storage = fakeStorage();
    const record = recordUpdateRollback('0.1.4120', '0.1.4200', storage, 0);
    expect(rollbackOffer(record, '0.1.4300', 13 * DAY)?.fromVersion).toBe('0.1.4120');
    expect(rollbackOffer(record, '0.1.4200', 15 * DAY)).toBeNull();
    expect(rollbackOffer(record, '0.1.4120', DAY)).toBeNull();
  });

  test('offers count against the launch cap and clear ends the offer', () => {
    const storage = fakeStorage();
    let record = recordUpdateRollback('0.1.4120', '0.1.4200', storage, 0);
    if (!record) throw new Error('record expected');
    for (let launch = 0; launch < 3; launch++) {
      expect(rollbackOffer(record, '0.1.4200', DAY)).not.toBeNull();
      record = markRollbackOffered(record, storage);
    }
    expect(readUpdateRollback(storage)?.offers).toBe(3);
    expect(rollbackOffer(record, '0.1.4200', DAY)).toBeNull();
    clearUpdateRollback(storage);
    expect(readUpdateRollback(storage)).toBeNull();
  });

  test('only genuine upgrades record, junk reads as no record', () => {
    const storage = fakeStorage();
    expect(recordUpdateRollback('0.1.4200', '0.1.4200', storage, 0)).toBeNull();
    expect(recordUpdateRollback('0.1.4200', '0.1.4120', storage, 0)).toBeNull();
    expect(recordUpdateRollback('dev', '0.1.4200', storage, 0)).toBeNull();
    storage.setItem('dockflow-update-rollback', '{"fromVersion":4121}');
    expect(readUpdateRollback(storage)).toBeNull();
    storage.setItem('dockflow-update-rollback', 'not json');
    expect(readUpdateRollback(storage)).toBeNull();
  });
});
