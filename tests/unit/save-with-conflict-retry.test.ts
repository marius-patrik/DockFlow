import { describe, expect, test } from 'bun:test';
import { advanceSaveBase } from '@/lib/save-queue/advance-save-base';
import { canonicalJson } from '@/lib/save-queue/canonical-json';
import { isStrictlyNewerTimestamp } from '@/lib/save-queue/is-strictly-newer-timestamp';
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

describe('canonicalJson (identical layout re-save detection)', () => {
  test('key order does not matter, nested included', () => {
    expect(canonicalJson({ b: 1, a: { d: [1, 2], c: 'x' } })).toBe(
      canonicalJson({ a: { c: 'x', d: [1, 2] }, b: 1 }),
    );
  });

  test('array order and values do matter', () => {
    expect(canonicalJson({ a: [1, 2] })).not.toBe(canonicalJson({ a: [2, 1] }));
    expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ a: 2 }));
    expect(canonicalJson({ a: null })).not.toBe(canonicalJson({}));
  });

  test('undefined object values are dropped like JSON', () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe(canonicalJson({ a: 1 }));
  });
});

describe('isStrictlyNewerTimestamp (no equal-timestamp re-push loop)', () => {
  const t = '2026-12-28T03:00:00.000Z';
  test('equal timestamps are already synced, never a re-push', () => {
    expect(isStrictlyNewerTimestamp(t, t)).toBe(false);
  });
  test('strictly later is newer, earlier is not', () => {
    expect(isStrictlyNewerTimestamp('2026-12-28T03:00:01.000Z', t)).toBe(true);
    expect(isStrictlyNewerTimestamp('2026-12-28T02:59:59.000Z', t)).toBe(false);
  });
  test('missing or unparseable timestamps never push', () => {
    expect(isStrictlyNewerTimestamp(null, t)).toBe(false);
    expect(isStrictlyNewerTimestamp(t, undefined)).toBe(false);
    expect(isStrictlyNewerTimestamp('not-a-date', t)).toBe(false);
    expect(isStrictlyNewerTimestamp(t, 'not-a-date')).toBe(false);
  });
});
