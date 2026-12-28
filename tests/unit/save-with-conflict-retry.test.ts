import { describe, expect, test } from 'bun:test';
import { advanceSaveBase } from '@/lib/save-queue/advance-save-base';
import { saveWithConflictRetry } from '@/lib/save-queue/save-with-conflict-retry';

const conflict = () =>
  Object.assign(new Error('Record changed since base'), {
    data: { code: 'CONFLICT', httpStatus: 409 },
  });

describe('saveWithConflictRetry', () => {
  test('saves once when the base is current', async () => {
    const bases: Array<string | undefined> = [];
    const result = await saveWithConflictRetry(
      async (base) => {
        bases.push(base);
        return 'saved';
      },
      async () => 'unused',
      'base-1',
    );
    expect(result).toBe('saved');
    expect(bases).toEqual(['base-1']);
  });

  test('recovers silently from a 409 by re-reading the base and retrying', async () => {
    const bases: Array<string | undefined> = [];
    const result = await saveWithConflictRetry(
      async (base) => {
        bases.push(base);
        if (base !== 'base-2') throw conflict();
        return 'saved';
      },
      async () => 'base-2',
      'base-1',
    );
    expect(result).toBe('saved');
    expect(bases).toEqual(['base-1', 'base-2']);
  });

  test('gives up after bounded retries and surfaces the conflict', async () => {
    let attempts = 0;
    await expect(
      saveWithConflictRetry(
        async () => {
          attempts += 1;
          throw conflict();
        },
        async () => `base-${attempts}`,
        'base-0',
        2,
      ),
    ).rejects.toThrow('Record changed');
    expect(attempts).toBe(3);
  });

  test('retry base never regresses below the version named in the conflict', async () => {
    const bases: Array<string | undefined> = [];
    const named = '2026-12-28T03:00:00.000Z';
    const result = await saveWithConflictRetry(
      async (base) => {
        bases.push(base);
        if (base !== named) {
          throw Object.assign(new Error(`Record changed since x; current updatedAt is ${named}`), {
            data: { code: 'CONFLICT', httpStatus: 409 },
          });
        }
        return 'saved';
      },
      async () => '2026-12-28T02:00:00.000Z',
      '2026-12-28T01:00:00.000Z',
    );
    expect(result).toBe('saved');
    expect(bases).toEqual(['2026-12-28T01:00:00.000Z', named]);
  });

  test('advanceSaveBase is monotonic', () => {
    expect(advanceSaveBase(undefined, '2026-12-28T01:00:00.000Z')).toBe('2026-12-28T01:00:00.000Z');
    expect(advanceSaveBase('2026-12-28T03:00:00.000Z', '2026-12-28T02:00:00.000Z')).toBe(
      '2026-12-28T03:00:00.000Z',
    );
    expect(advanceSaveBase('2026-12-28T02:00:00.000Z', '2026-12-28T03:00:00.000Z')).toBe(
      '2026-12-28T03:00:00.000Z',
    );
    expect(advanceSaveBase('2026-12-28T02:00:00.000Z', undefined)).toBe('2026-12-28T02:00:00.000Z');
  });

  test('non-conflict failures surface immediately without retry', async () => {
    let attempts = 0;
    await expect(
      saveWithConflictRetry(
        async () => {
          attempts += 1;
          throw new Error('offline');
        },
        async () => 'base-2',
        'base-1',
      ),
    ).rejects.toThrow('offline');
    expect(attempts).toBe(1);
  });
});
