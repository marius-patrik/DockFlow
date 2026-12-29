import { describe, expect, test } from 'bun:test';
import { orderSwitcherCandidates } from '../../../packages/client/src/lib/switcher/order-switcher-candidates';
import { toggleSwitcherFavourite } from '../../../packages/client/src/lib/switcher/toggle-switcher-favourite';

describe('orderSwitcherCandidates', () => {
  test('open favourites pin first in MRU order, rest follow in MRU order', () => {
    expect(
      orderSwitcherCandidates(['a', 'b', 'c', 'd'], ['c', 'a', 'b', 'd'], 'a', ['d', 'b']),
    ).toEqual(['b', 'd', 'c']);
  });

  test('active and closed favourites drop out, no favourites keeps MRU order', () => {
    expect(orderSwitcherCandidates(['a', 'b'], ['b', 'a'], 'a', ['a', 'gone'])).toEqual(['b']);
    expect(orderSwitcherCandidates(['a', 'b', 'c'], ['c', 'b'], 'a', [])).toEqual(['c', 'b']);
  });
});

describe('toggleSwitcherFavourite', () => {
  test('adds once and removes on second toggle', () => {
    expect(toggleSwitcherFavourite(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleSwitcherFavourite(['a', 'b'], 'b')).toEqual(['a']);
  });
});
