import { describe, expect, test } from 'bun:test';
import {
  normalizeQuickPickItem,
  normalizeQuickPickOptions,
  planQuickPick,
} from '@/lib/vscode-quick-pick';

const ITEMS = [
  { id: 'sep-fruit', label: 'Fruit', kind: 'separator' },
  { id: 'apple', label: 'Apple', description: 'red' },
  { id: 'apricot', label: 'Apricot', detail: 'stone fruit' },
  { id: 'sep-veg', label: 'Vegetables', kind: 'separator' },
  { id: 'carrot', label: 'Carrot' },
];

describe('vscode extension quick pick', () => {
  test('normalise: string shorthand, defaults, refusals by name', () => {
    const plain = normalizeQuickPickItem('  Plain  ', 0);
    expect('item' in plain && plain.item.id).toBe('  Plain  ');
    expect('item' in plain && plain.item.kind).toBe('item');
    const codes = [
      normalizeQuickPickItem(42, 0),
      normalizeQuickPickItem({ label: ' ' }, 0),
      normalizeQuickPickItem({ label: 'X', id: '' }, 0),
      normalizeQuickPickItem({ label: 'X', kind: 'header' }, 0),
      normalizeQuickPickItem({ label: 'X', picked: 'yes' }, 0),
    ].map((r) => ('refusal' in r ? r.refusal.code : 'ok'));
    expect(codes).toEqual([
      'invalid-payload',
      'invalid-label',
      'invalid-id',
      'invalid-kind',
      'invalid-payload',
    ]);
  });

  test('options: defaults and invalid option types refused, rest kept', () => {
    const { options, refusals } = normalizeQuickPickOptions({
      canPickMany: true,
      matchOnDetail: 'yes',
      title: 7,
    });
    expect(options.canPickMany).toBe(true);
    expect(options.matchOnDetail).toBe(false);
    expect(options.title).toBeUndefined();
    expect(refusals.map((r) => r.code)).toEqual(['invalid-option', 'invalid-option']);
  });

  test('duplicate ids refused, first kept; picked without canPickMany cleared', () => {
    const surface = planQuickPick({
      items: [
        { id: 'a', label: 'A', picked: true },
        { id: 'a', label: 'A again' },
      ],
    });
    expect(surface.items).toHaveLength(1);
    expect(surface.items[0]?.picked).toBe(false);
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'picked-requires-can-pick-many',
      'duplicate-id',
    ]);
  });

  test('no query: all visible in order, first selectable active', () => {
    const surface = planQuickPick({ items: ITEMS });
    expect(surface.visible.map((e) => e.item.id)).toEqual([
      'sep-fruit',
      'apple',
      'apricot',
      'sep-veg',
      'carrot',
    ]);
    expect(surface.activeId).toBe('apple');
    expect(surface.state).toBe('open');
    expect(surface.resultIds).toBeNull();
    expect(surface.counts).toEqual({ total: 5, visible: 5, selected: 0, filteredOut: 0 });
  });

  test('filter: substring + subsequence, highlights, separator groups collapse', () => {
    const surface = planQuickPick({ items: ITEMS, query: 'ap' });
    expect(surface.visible.map((e) => e.item.id)).toEqual(['sep-fruit', 'apple', 'apricot']);
    expect(surface.visible[1]?.highlights.label).toEqual([[0, 2]]);
    expect(surface.visible[1]?.matchedOn).toEqual(['label']);
    expect(surface.counts.filteredOut).toBe(1);
    const subseq = planQuickPick({ items: ITEMS, query: 'crt' });
    expect(subseq.visible.map((e) => e.item.id)).toEqual(['sep-veg', 'carrot']);
    expect(subseq.visible[1]?.highlights.label).toEqual([
      [0, 1],
      [2, 3],
      [5, 6],
    ]);
  });

  test('matchOnDescription/detail off by default, on when opted in', () => {
    expect(planQuickPick({ items: ITEMS, query: 'red' }).visible).toHaveLength(0);
    const byDescription = planQuickPick({
      items: ITEMS,
      query: 'red',
      options: { matchOnDescription: true },
    });
    expect(byDescription.visible.map((e) => e.item.id)).toEqual(['sep-fruit', 'apple']);
    expect(byDescription.visible[1]?.matchedOn).toEqual(['description']);
    const byDetail = planQuickPick({
      items: ITEMS,
      query: 'stone',
      options: { matchOnDetail: true },
    });
    expect(byDetail.visible.map((e) => e.item.id)).toEqual(['sep-fruit', 'apricot']);
  });

  test('alwaysShow survives the filter; sortByLabel orders and drops separators', () => {
    const surface = planQuickPick({
      items: [...ITEMS, { id: 'pin', label: 'Pinned', alwaysShow: true }],
      query: 'zzz',
    });
    // The pinned item sits in the Vegetables group, so its header stays.
    expect(surface.visible.map((e) => e.item.id)).toEqual(['sep-veg', 'pin']);
    expect(surface.visible[1]?.matchedOn).toEqual(['alwaysShow']);
    const sorted = planQuickPick({
      items: ITEMS,
      query: 'a',
      options: { sortByLabel: true },
    });
    expect(sorted.visible.every((e) => e.item.kind === 'item')).toBe(true);
    const scores = sorted.visible.map((e) => e.score);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
  });

  test('canPickMany: initial picked, toggle, toggleAll over visible only', () => {
    const surface = planQuickPick({
      items: [
        { id: 'a', label: 'Alpha', picked: true },
        { id: 'b', label: 'Beta' },
        { id: 'c', label: 'Gamma' },
      ],
      options: { canPickMany: true },
      operations: [{ type: 'setQuery', query: 'ta' }, { type: 'toggleAll' }, { type: 'accept' }],
    });
    // 'ta' matches Beta only; toggleAll checks it, Alpha stays checked.
    expect(surface.selectedIds).toEqual(['a', 'b']);
    expect(surface.state).toBe('accepted');
    expect(surface.resultIds).toEqual(['a', 'b']);
  });

  test('toggle refusals: single mode, separator, unknown id', () => {
    const surface = planQuickPick({
      items: ITEMS,
      operations: [
        { type: 'toggle', id: 'apple' },
        { type: 'toggle', id: 'sep-fruit' },
        { type: 'toggle', id: 'nope' },
      ],
    });
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'toggle-requires-can-pick-many',
      'separator-not-selectable',
      'unknown-item',
    ]);
    expect(surface.selectedIds).toEqual([]);
  });

  test('navigation wraps, skips separators, setActive validates visibility', () => {
    const surface = planQuickPick({
      items: ITEMS,
      operations: [
        { type: 'moveActive', delta: -1 },
        { type: 'moveActive', delta: 1 },
        { type: 'setActive', id: 'sep-veg' },
        { type: 'setQuery', query: 'car' },
        { type: 'setActive', id: 'apple' },
        { type: 'moveActive', delta: 0 },
      ],
    });
    expect(surface.activeId).toBe('carrot');
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'separator-not-selectable',
      'item-not-visible',
      'invalid-move',
    ]);
  });

  test('accept resolves active id; accept with nothing visible stays open', () => {
    const accepted = planQuickPick({
      items: ITEMS,
      operations: [{ type: 'setActive', id: 'apricot' }, { type: 'accept' }],
    });
    expect(accepted.state).toBe('accepted');
    expect(accepted.resultIds).toEqual(['apricot']);
    const empty = planQuickPick({
      items: ITEMS,
      query: 'zzz',
      operations: [{ type: 'accept' }],
    });
    expect(empty.state).toBe('open');
    expect(empty.refusals.map((r) => r.code)).toEqual(['no-active-item']);
  });

  test('hide cancels with null result; later operations refused as closed', () => {
    const surface = planQuickPick({
      items: ITEMS,
      operations: [{ type: 'hide' }, { type: 'accept' }],
    });
    expect(surface.state).toBe('cancelled');
    expect(surface.resultIds).toBeNull();
    expect(surface.refusals.map((r) => r.code)).toEqual(['quick-pick-closed']);
  });

  test('activeId option honoured, invalid ones refused by name', () => {
    expect(planQuickPick({ items: ITEMS, options: { activeId: 'carrot' } }).activeId).toBe(
      'carrot',
    );
    const bad = planQuickPick({ items: ITEMS, options: { activeId: 'sep-fruit' } });
    expect(bad.activeId).toBe('apple');
    expect(bad.refusals.map((r) => r.code)).toEqual(['separator-not-selectable']);
    const unknown = planQuickPick({ items: ITEMS, options: { activeId: 'ghost' } });
    expect(unknown.refusals.map((r) => r.code)).toEqual(['unknown-item']);
  });

  test('property: visible selectable ids are unique and active is visible or null', () => {
    for (const query of ['', 'a', 'ap', 'car', 'zzz', 'e']) {
      const surface = planQuickPick({
        items: ITEMS,
        query,
        options: { canPickMany: true, matchOnDescription: true, matchOnDetail: true },
        operations: [{ type: 'moveActive', delta: 2 }],
      });
      const ids = surface.visible.map((e) => e.item.id);
      expect(new Set(ids).size).toBe(ids.length);
      if (surface.activeId !== null) expect(ids).toContain(surface.activeId);
      expect(surface.visible.filter((e) => e.active)).toHaveLength(
        surface.activeId === null ? 0 : 1,
      );
    }
  });
});
