import { describe, expect, test } from 'bun:test';
import type { RecipientTable } from '../../../packages/client/src/lib/document/mailings';
import {
  previewIndices,
  previewMove,
  previewRecord,
  previewState,
} from '../../../packages/client/src/lib/document/mailings-preview';

// Included: 0, 2, 3, 5 (1 and 4 excluded).
const table: RecipientTable = {
  fields: ['name'],
  records: ['Ana', 'Bo', 'Cy', 'Di', 'Ed', 'Fi'].map((name) => ({ name })),
  included: [true, false, true, true, false, true],
};

describe('document mailings preview navigation', () => {
  test('indices and state cover included records only', () => {
    expect(previewIndices(table)).toEqual([0, 2, 3, 5]);
    expect(previewState(table, 2)).toEqual({
      index: 2,
      position: 2,
      total: 4,
      canPrevious: true,
      canNext: true,
    });
    expect(previewState(table)).toEqual({
      index: 0,
      position: 1,
      total: 4,
      canPrevious: false,
      canNext: true,
    });
  });

  test('first/previous/next/last skip excluded and clamp at the ends', () => {
    expect(previewMove(table, 3, 'first').index).toBe(0);
    expect(previewMove(table, 3, 'previous').index).toBe(2);
    expect(previewMove(table, 3, 'next').index).toBe(5);
    expect(previewMove(table, 0, 'last')).toEqual({
      index: 5,
      position: 4,
      total: 4,
      canPrevious: true,
      canNext: false,
    });
    expect(previewMove(table, 0, 'previous').index).toBe(0);
    expect(previewMove(table, 5, 'next').index).toBe(5);
  });

  test('go-to is a 1-based included position, clamped, junk keeps place', () => {
    expect(previewMove(table, 0, { goTo: 3 }).index).toBe(3);
    expect(previewMove(table, 0, { goTo: 99 }).index).toBe(5);
    expect(previewMove(table, 5, { goTo: 0 }).index).toBe(0);
    expect(previewMove(table, 5, { goTo: -4 }).index).toBe(0);
    expect(previewMove(table, 2, { goTo: 'three' }).index).toBe(2);
    expect(previewMove(table, 2, { goTo: 2.9 }).index).toBe(2);
  });

  test('stale or excluded current index snaps to nearest included', () => {
    expect(previewState(table, 1).index).toBe(2);
    expect(previewState(table, 4).index).toBe(5);
    expect(previewState(table, 99).index).toBe(5);
    expect(previewState(table, -3).index).toBe(0);
    expect(previewState(table, Number.NaN).index).toBe(0);
    expect(previewMove(table, 4, 'previous').index).toBe(3);
  });

  test('empty and all-excluded tables preview nothing', () => {
    const empty: RecipientTable = { fields: [], records: [], included: [] };
    const excluded: RecipientTable = { ...table, included: table.included.map(() => false) };
    for (const t of [empty, excluded]) {
      expect(previewState(t, 0)).toEqual({
        index: null,
        position: 0,
        total: 0,
        canPrevious: false,
        canNext: false,
      });
      expect(previewMove(t, 0, 'next').index).toBeNull();
      expect(previewMove(t, 0, { goTo: 1 }).index).toBeNull();
      expect(previewRecord(t, 0)).toBeNull();
    }
  });

  test('previewRecord returns the snapped record with its state', () => {
    const preview = previewRecord(table, 4);
    expect(preview?.record).toEqual({ name: 'Fi' });
    expect(preview?.state.position).toBe(4);
  });

  test('property: moves always land on an included record or null', () => {
    let seed = 43_032;
    const rand = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const moves = ['first', 'previous', 'next', 'last'] as const;
    for (let trial = 0; trial < 200; trial++) {
      const count = Math.floor(rand() * 9);
      const t: RecipientTable = {
        fields: ['name'],
        records: Array.from({ length: count }, (_, i) => ({ name: `R${i}` })),
        included: Array.from({ length: count }, () => rand() < 0.6),
      };
      const included = previewIndices(t);
      let current: unknown = Math.floor(rand() * (count + 4)) - 2;
      for (let step = 0; step < 6; step++) {
        const state =
          rand() < 0.3
            ? previewMove(t, current, { goTo: Math.floor(rand() * (count + 3)) })
            : previewMove(t, current, moves[Math.floor(rand() * moves.length)] as never);
        if (included.length === 0) {
          expect(state).toEqual({
            index: null,
            position: 0,
            total: 0,
            canPrevious: false,
            canNext: false,
          });
        } else {
          expect(included[state.position - 1]).toBe(state.index as number);
          expect(state.total).toBe(included.length);
          expect(state.canPrevious).toBe(state.position > 1);
          expect(state.canNext).toBe(state.position < included.length);
        }
        current = state.index;
      }
    }
  });
});
