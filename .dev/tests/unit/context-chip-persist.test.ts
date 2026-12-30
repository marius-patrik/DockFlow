import { describe, expect, test } from 'bun:test';
import { ContextItem } from '../../../packages/client/src/lib/context-bus-core';
import { loadPersistedChips } from '../../../packages/client/src/lib/context-chips/load-persisted-chips';
import { parsePersistedChips } from '../../../packages/client/src/lib/context-chips/parse-persisted-chips';
import { persistedChipsKey } from '../../../packages/client/src/lib/context-chips/persisted-chips-key';
import type { ChipStorage } from '../../../packages/client/src/lib/context-chips/persisted-chips-storage';
import { savePersistedChips } from '../../../packages/client/src/lib/context-chips/save-persisted-chips';
import type { ContextItem } from '../../../packages/lib/src/context-bus-core';

const NOW = Date.parse('2026-12-28T22:00:00.000Z');

function chip(overrides: Partial<ContextItem> = {}): ContextItem {
  return {
    id: 'chip-1',
    kind: 'file',
    label: 'app.ts',
    source: { panelId: 'files', targetType: 'file' },
    ref: { path: 'packages/client/src/app.ts', range: { startLine: 3, endLine: 9 } },
    body: 'export const x = 1;',
    language: 'ts',
    capturedAt: '2026-12-28T21:00:00.000Z',
    ...overrides,
  };
}

describe('parsePersistedChips', () => {
  test('round-trips a valid chip exactly', () => {
    expect(parsePersistedChips([chip()], NOW)).toEqual([chip()]);
  });

  test('keeps valid chips and drops junk, unknown kinds and sensitive sources', () => {
    const parsed = parsePersistedChips(
      [
        chip(),
        'junk',
        chip({ id: 'bad-kind', kind: 'secret' as ContextItem['kind'] }),
        chip({ id: 'env', ref: { path: '.env' } }),
        chip({ id: 'vault', source: { panelId: 'keychain', targetType: 'keychain-item' } }),
        chip({ id: '', label: 'no id' }),
      ],
      NOW,
    );
    expect(parsed.map((entry) => entry.id)).toEqual(['chip-1']);
  });

  test('expired captures drop, fresh ones stay, duplicates collapse to the last', () => {
    const parsed = parsePersistedChips(
      [
        chip({ id: 'old', capturedAt: '2026-12-01T00:00:00.000Z' }),
        chip({ id: 'dup', label: 'first' }),
        chip({ id: 'dup', label: 'last' }),
      ],
      NOW,
    );
    expect(parsed.map((entry) => entry.label)).toEqual(['last']);
  });

  test('unknown fields are dropped, known ref fields survive', () => {
    const parsed = parsePersistedChips(
      [{ ...chip(), evil: 'x', ref: { path: 'a.ts', evil: 1, number: 7 } }],
      NOW,
    );
    expect(parsed).toEqual([{ ...chip(), ref: { path: 'a.ts', number: 7 } }]);
  });
});

describe('persisted chip storage', () => {
  function memoryStorage(): ChipStorage & { map: Map<string, string> } {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => void map.set(key, value),
      removeItem: (key) => void map.delete(key),
    };
  }

  test('save then load returns the same chips under the account key', () => {
    const storage = memoryStorage();
    savePersistedChips([chip()], storage);
    expect([...storage.map.keys()]).toEqual([persistedChipsKey()]);
    expect(loadPersistedChips(storage, NOW)).toEqual([chip()]);
  });

  test('saving no chips clears the stored copy', () => {
    const storage = memoryStorage();
    savePersistedChips([chip()], storage);
    savePersistedChips([], storage);
    expect(loadPersistedChips(storage, NOW)).toEqual([]);
    expect(storage.map.size).toBe(0);
  });
});
