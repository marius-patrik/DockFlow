import { describe, expect, test } from 'bun:test';
import { orderSessions } from '../../../packages/client/src/lib/session/order-sessions';

const row = (id: string, createdAt: string | Date) => ({ id, createdAt });

describe('orderSessions', () => {
  test('current session first, then newest sign-in first', () => {
    const rows = [
      row('old', '2026-12-01T10:00:00Z'),
      row('new', '2026-12-29T10:00:00Z'),
      row('current', '2026-12-10T10:00:00Z'),
    ];
    expect(orderSessions(rows, 'current').map((r) => r.id)).toEqual(['current', 'new', 'old']);
  });

  test('without a current id it is purely newest first, Date values included', () => {
    const rows = [row('a', new Date('2026-12-02T00:00:00Z')), row('b', '2026-12-03T00:00:00Z')];
    expect(orderSessions(rows, null).map((r) => r.id)).toEqual(['b', 'a']);
    expect(orderSessions(rows, undefined).map((r) => r.id)).toEqual(['b', 'a']);
    expect(orderSessions(rows, 'missing').map((r) => r.id)).toEqual(['b', 'a']);
  });

  test('undatable rows sink last and equal instants tie-break by id', () => {
    const rows = [
      row('z-undated', 'not-a-date'),
      row('b', '2026-12-03T00:00:00Z'),
      row('a', '2026-12-03T00:00:00Z'),
      row('a-undated', ''),
    ];
    expect(orderSessions(rows, null).map((r) => r.id)).toEqual([
      'a',
      'b',
      'a-undated',
      'z-undated',
    ]);
  });

  test('current session stays first even when undatable; input is not mutated', () => {
    const rows = [row('new', '2026-12-29T10:00:00Z'), row('current', 'not-a-date')];
    expect(orderSessions(rows, 'current').map((r) => r.id)).toEqual(['current', 'new']);
    expect(rows.map((r) => r.id)).toEqual(['new', 'current']);
    expect(orderSessions([], 'current')).toEqual([]);
  });
});
