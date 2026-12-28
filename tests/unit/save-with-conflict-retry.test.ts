import { describe, expect, test } from 'bun:test';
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
