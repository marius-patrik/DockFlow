import { describe, expect, test } from 'bun:test';
import { assertWriteBaseCurrent } from '../../../packages/server/src/assert-write-base-current';

/**
 * database.md §20 concurrent-edit/version-conflict: a whole-record
 * save based on a stale `updatedAt` is refused with CONFLICT so the
 * stale writer reconciles instead of clobbering; a fresh base and an
 * omitted base (older clients, last-write-wins) are accepted. The
 * real-Postgres half lives in .dev/scripts/db-wiring-smoke.ts.
 */
describe('assertWriteBaseCurrent (database.md §20)', () => {
  const current = new Date('2026-12-29T12:00:00.000Z');

  test('fresh base equal to the stored updatedAt is accepted', () => {
    expect(() => assertWriteBaseCurrent('2026-12-29T12:00:00.000Z', current)).not.toThrow();
  });

  test('base newer than the stored updatedAt is accepted', () => {
    expect(() => assertWriteBaseCurrent('2026-12-29T12:00:01.000Z', current)).not.toThrow();
  });

  test('stale base is refused with CONFLICT naming both instants', () => {
    let code = '';
    let message = '';
    try {
      assertWriteBaseCurrent('2026-12-29T11:59:59.000Z', current);
    } catch (error) {
      code = (error as { code?: string }).code ?? '';
      message = error instanceof Error ? error.message : '';
    }
    expect(code).toBe('CONFLICT');
    expect(message).toContain('2026-12-29T11:59:59.000Z');
    expect(message).toContain('2026-12-29T12:00:00.000Z');
  });

  test('omitted base and missing row keep last-write-wins', () => {
    expect(() => assertWriteBaseCurrent(undefined, current)).not.toThrow();
    expect(() => assertWriteBaseCurrent('2026-12-29T11:00:00.000Z', null)).not.toThrow();
    expect(() => assertWriteBaseCurrent('2026-12-29T11:00:00.000Z', undefined)).not.toThrow();
  });
});
