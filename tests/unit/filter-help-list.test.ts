import { describe, expect, test } from 'bun:test';
import { filterHelpList } from '../../src/lib/help/filter-help-list';

const entries = [
  { title: 'Průzkumník files', surface: 'Explorer', date: '2026-12-20' },
  { title: 'Database grid export', surface: 'Database', date: '2026-12-21' },
  { title: 'Explorer breadcrumbs', surface: 'Explorer', date: '2026-12-22' },
];
const text = (e: (typeof entries)[number]) => `${e.title} ${e.surface} ${e.date}`;

describe('filterHelpList', () => {
  test('empty query returns every entry in order', () => {
    expect(filterHelpList(entries, '  ', text)).toEqual(entries);
  });
  test('every token must match, diacritics folded', () => {
    expect(filterHelpList(entries, 'pruzkumnik explorer', text)).toEqual([entries[0]]);
    expect(filterHelpList(entries, 'explorer 2026-12-22', text)).toEqual([entries[2]]);
  });
  test('no match returns an empty list for the empty state', () => {
    expect(filterHelpList(entries, 'keychain', text)).toEqual([]);
  });
});
