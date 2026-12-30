import { describe, expect, test } from 'bun:test';
import { normalizeSource } from '../../../packages/client/src/lib/document/references';
import {
  copySources,
  deleteSources,
  editSource,
  foldSourceText,
  normalizeSourceManager,
  searchSources,
  sortSources,
  sourceManagerSummary,
} from '../../../packages/client/src/lib/document/source-manager';

const src = (id: string, extra: Record<string, unknown> = {}) =>
  normalizeSource({
    id,
    type: 'book',
    authors: ['Smith, John'],
    title: `Title ${id}`,
    year: '2020',
    ...extra,
  });

const state = () => ({
  master: [
    src('smith2020'),
    src('novak2019', { authors: ['Novák, Petr'], title: 'Česká kniha', year: '2019' }),
  ],
  current: [
    src('smith2020'),
    src('doe2021', { authors: ['Doe, Jane'], year: '2021', placeholder: true }),
  ],
});

describe('document Source Manager', () => {
  test('normalize drops duplicate tags by name, first wins, junk tolerated', () => {
    const { state: s, issues } = normalizeSourceManager({
      master: [{ id: 'a', title: 'First' }, { id: 'a', title: 'Second' }, null, 'junk'],
      current: 'nope',
    });
    expect(s.master.map((x) => x.title)).toEqual(['First', '']);
    expect(s.current).toEqual([]);
    expect(issues.map((i) => i.code)).toEqual(['duplicate-tag', 'duplicate-tag']);
    expect(normalizeSourceManager(undefined).state).toEqual({ master: [], current: [] });
  });

  test('copy master to current adds, identical copy is a no-op', () => {
    const added = copySources(state(), 'master-to-current', ['novak2019', 'smith2020']);
    expect(added.changed).toEqual(['novak2019']);
    expect(added.issues).toEqual([]);
    expect(added.state.current.map((s) => s.id)).toEqual(['smith2020', 'doe2021', 'novak2019']);
    // Source list untouched, copied record is a copy not a reference.
    expect(added.state.master).toHaveLength(2);
    const copied = added.state.current[2] as { authors: string[] };
    copied.authors.push('Mutated');
    expect(state().master[1]?.authors).toEqual(['Novák, Petr']);
  });

  test('copy conflict refuses by default and honours replace/keep/rename', () => {
    const diverged = state();
    diverged.current[0] = src('smith2020', { title: 'Edited in document' });
    const refused = copySources(diverged, 'master-to-current', ['smith2020']);
    expect(refused.changed).toEqual([]);
    expect(refused.issues.map((i) => i.code)).toEqual(['copy-conflict']);
    expect(refused.state.current[0]?.title).toBe('Edited in document');

    const replaced = copySources(diverged, 'master-to-current', ['smith2020'], 'replace');
    expect(replaced.changed).toEqual(['smith2020']);
    expect(replaced.state.current[0]?.title).toBe('Title smith2020');

    const kept = copySources(diverged, 'master-to-current', ['smith2020'], 'keep');
    expect(kept.changed).toEqual([]);
    expect(kept.issues.map((i) => i.code)).toEqual(['kept-existing']);

    const renamed = copySources(diverged, 'master-to-current', ['smith2020'], 'rename');
    expect(renamed.changed).toEqual(['smith2020-2']);
    expect(renamed.state.current.map((s) => s.id)).toContain('smith2020-2');
  });

  test('copy current to master and unknown ids are named', () => {
    const result = copySources(state(), 'current-to-master', ['doe2021', 'ghost', 'doe2021']);
    expect(result.changed).toEqual(['doe2021']);
    expect(result.issues.map((i) => i.code)).toEqual(['unknown-source']);
    expect(result.state.master.map((s) => s.id)).toEqual(['smith2020', 'novak2019', 'doe2021']);
  });

  test('edit patches one list only, tag rename collision refused', () => {
    const edited = editSource(state(), 'current', 'doe2021', {
      title: 'Real Title',
      placeholder: false,
    });
    expect(edited.changed).toEqual(['doe2021']);
    expect(edited.state.current[1]?.title).toBe('Real Title');
    expect(edited.state.current[1]?.placeholder).toBe(false);
    expect(edited.state.master).toEqual(state().master);

    const renamed = editSource(state(), 'current', 'doe2021', { id: 'doe-real' });
    expect(renamed.changed).toEqual(['doe-real']);
    const collision = editSource(state(), 'current', 'doe2021', { id: 'smith2020' });
    expect(collision.changed).toEqual([]);
    expect(collision.issues.map((i) => i.code)).toEqual(['tag-taken']);
    expect(collision.state.current.map((s) => s.id)).toEqual(['smith2020', 'doe2021']);
    expect(editSource(state(), 'master', 'ghost', {}).issues.map((i) => i.code)).toEqual([
      'unknown-source',
    ]);
  });

  test('delete refuses cited current sources unless forced; master unaffected by citations', () => {
    const refused = deleteSources(state(), 'current', ['smith2020', 'doe2021'], {
      citedIds: ['smith2020'],
    });
    expect(refused.changed).toEqual(['doe2021']);
    expect(refused.issues.map((i) => i.code)).toEqual(['source-cited']);
    expect(refused.state.current.map((s) => s.id)).toEqual(['smith2020']);

    const forced = deleteSources(state(), 'current', ['smith2020'], {
      citedIds: ['smith2020'],
      force: true,
    });
    expect(forced.state.current.map((s) => s.id)).toEqual(['doe2021']);

    const master = deleteSources(state(), 'master', ['smith2020', 'ghost'], {
      citedIds: ['smith2020'],
    });
    expect(master.changed).toEqual(['smith2020']);
    expect(master.issues.map((i) => i.code)).toEqual(['unknown-source']);
  });

  test('search is token-AND, diacritic and case insensitive', () => {
    const list = state().master;
    expect(searchSources(list, '').map((s) => s.id)).toEqual(['smith2020', 'novak2019']);
    expect(searchSources(list, 'novak ceska').map((s) => s.id)).toEqual(['novak2019']);
    expect(searchSources(list, 'SMITH 2020').map((s) => s.id)).toEqual(['smith2020']);
    expect(searchSources(list, 'smith 2019')).toEqual([]);
    expect(foldSourceText('Novák ŘÍP')).toBe('novak rip');
  });

  test('sort by author/title/year/type/tag, undated last ascending', () => {
    const list = [
      src('b', { authors: ['Zed, A'], title: 'Beta', year: '', type: 'journal' }),
      src('a', { authors: ['Alpha, A'], title: 'Alpha', year: '2022', type: 'book' }),
      src('c', { authors: ['Alpha, A'], title: 'Gamma', year: '1999', type: 'website' }),
    ];
    expect(sortSources(list, 'author').map((s) => s.id)).toEqual(['a', 'c', 'b']);
    expect(sortSources(list, 'year').map((s) => s.id)).toEqual(['c', 'a', 'b']);
    expect(sortSources(list, 'year', 'desc').map((s) => s.id)).toEqual(['b', 'a', 'c']);
    expect(sortSources(list, 'type').map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(sortSources(list, 'title').map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(sortSources(list, 'tag', 'desc').map((s) => s.id)).toEqual(['c', 'b', 'a']);
    // Input order preserved (no mutation).
    expect(list.map((s) => s.id)).toEqual(['b', 'a', 'c']);
  });

  test('summary splits master-only, current-only, shared, diverged, placeholders', () => {
    const s = state();
    s.current[0] = src('smith2020', { title: 'Diverged' });
    expect(sourceManagerSummary(s)).toEqual({
      masterCount: 2,
      currentCount: 2,
      masterOnly: ['novak2019'],
      currentOnly: ['doe2021'],
      shared: [],
      diverged: ['smith2020'],
      masterPlaceholders: [],
      currentPlaceholders: ['doe2021'],
    });
    expect(sourceManagerSummary(state()).shared).toEqual(['smith2020']);
  });
});
