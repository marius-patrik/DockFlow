import { describe, expect, test } from 'bun:test';
import type { FormRecoveryStorage } from '@/lib/form-recovery/form-recovery-storage';
import { isRecoverableField } from '@/lib/form-recovery/is-recoverable-field';
import { parseFormRecovery } from '@/lib/form-recovery/parse-form-recovery';
import { readFormRecovery } from '@/lib/form-recovery/read-form-recovery';
import { upsertFormRecovery } from '@/lib/form-recovery/upsert-form-recovery';
import { writeFormRecovery } from '@/lib/form-recovery/write-form-recovery';

const NOW = 1_800_000_000_000;

function memoryStorage(): FormRecoveryStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe('form recovery', () => {
  test('typed fields round-trip through storage for the same form', () => {
    const storage = memoryStorage();
    writeFormRecovery('github-create:issue:a/b', { title: 'Bug', body: 'Steps…' }, NOW, storage);
    expect(readFormRecovery('github-create:issue:a/b', NOW, storage)).toEqual({
      title: 'Bug',
      body: 'Steps…',
    });
    expect(readFormRecovery('github-create:issue:c/d', NOW, storage)).toEqual({});
  });

  test('secret-named fields never enter the store, ordinary fields do', () => {
    const storage = memoryStorage();
    const stored = writeFormRecovery(
      'form',
      { title: 'Keep', password: 'hunter2', apiKey: 'sk-1', otpCode: '123456' },
      NOW,
      storage,
    );
    expect(stored).toEqual({ title: 'Keep' });
    expect(readFormRecovery('form', NOW, storage)).toEqual({ title: 'Keep' });
    expect(isRecoverableField('title')).toBe(true);
    expect(isRecoverableField('accessToken')).toBe(false);
  });

  test('clearing on submit removes the entry so nothing resurrects', () => {
    const storage = memoryStorage();
    writeFormRecovery('form', { title: 'Draft' }, NOW, storage);
    writeFormRecovery('form', {}, NOW + 1, storage);
    expect(readFormRecovery('form', NOW + 2, storage)).toEqual({});
    expect(storage.data.size).toBe(0);
  });

  test('expired and malformed entries read as none, fresh ones survive', () => {
    const parsed = parseFormRecovery(
      {
        fresh: { fields: { title: 'Fresh' }, updatedAt: NOW },
        stale: { fields: { title: 'Stale' }, updatedAt: NOW - 8 * 24 * 60 * 60 * 1000 },
        junk: { fields: 'nope', updatedAt: NOW },
        blank: { fields: { title: '   ' }, updatedAt: NOW },
      },
      NOW,
    );
    expect(Object.keys(parsed)).toEqual(['fresh']);
    expect(parsed.fresh?.fields).toEqual({ title: 'Fresh' });
  });

  test('upsert keeps other forms and caps to the most recent entries', () => {
    let map = upsertFormRecovery({}, 'a', { title: 'A' }, NOW);
    map = upsertFormRecovery(map, 'b', { title: 'B' }, NOW + 1);
    expect(map.a?.fields).toEqual({ title: 'A' });
    expect(map.b?.fields).toEqual({ title: 'B' });
    for (let i = 0; i < 25; i += 1) {
      map = upsertFormRecovery(map, `form-${i}`, { title: `T${i}` }, NOW + 10 + i);
    }
    expect(Object.keys(map)).toHaveLength(20);
    expect(map['form-24']?.fields).toEqual({ title: 'T24' });
  });
});
