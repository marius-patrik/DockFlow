import { describe, expect, test } from 'bun:test';
import {
  applyLoadedSourceEvent,
  filterLoadedSources,
  groupLoadedSources,
  type LoadedSource,
  loadedSourceCounts,
  loadedSourceKey,
  loadedSourcesFromSnapshot,
  resolveLoadedSourceOpenTarget,
  validateLoadedSource,
} from '../../../packages/client/src/lib/debug-loaded-sources';

const main: LoadedSource = { name: 'main.ts', path: '/app/src/main.ts' };
const internal: LoadedSource = {
  name: 'internal/main/run_main_module',
  sourceReference: 7,
  origin: 'internal',
  presentationHint: 'deemphasize',
};
const lib: LoadedSource = {
  name: 'util.ts',
  path: '/app/node_modules/x/util.ts',
  origin: 'module',
};

describe('debug loaded sources (PLAN 45)', () => {
  test('identity prefers source reference, then path, then name', () => {
    expect(loadedSourceKey({ name: 'a', path: '/a', sourceReference: 3 })).toBe('ref:3');
    expect(loadedSourceKey({ name: 'a', path: '/a', sourceReference: 0 })).toBe('path:/a');
    expect(loadedSourceKey({ name: 'a' })).toBe('name:a');
  });

  test('validation names missing name, bad reference and not-openable', () => {
    expect(validateLoadedSource({ name: ' ' }).map((i) => i.code)).toEqual([
      'missing-name',
      'not-openable',
    ]);
    expect(validateLoadedSource({ name: 'a', sourceReference: -1 }).map((i) => i.code)).toContain(
      'invalid-source-reference',
    );
    expect(validateLoadedSource({ name: 'a', sourceReference: 1.5 }).map((i) => i.code)).toContain(
      'invalid-source-reference',
    );
    expect(validateLoadedSource(main)).toEqual([]);
    expect(validateLoadedSource(internal)).toEqual([]);
  });

  test('snapshot dedupes last-wins, drops unusable, keeps not-openable listed', () => {
    const { sources, issues } = loadedSourcesFromSnapshot([
      main,
      { name: 'main.ts (reloaded)', path: '/app/src/main.ts' },
      { name: '', path: '/x' },
      { name: 'ghost' },
    ]);
    expect(sources.map((s) => s.name)).toEqual(['main.ts (reloaded)', 'ghost']);
    expect(issues.map((i) => i.code)).toContain('duplicate-source');
    expect(issues.map((i) => i.code)).toContain('missing-name');
    expect(issues.map((i) => i.code)).toContain('not-openable');
  });

  test('events upsert, changed-unknown inserts, removal is honest', () => {
    let state = applyLoadedSourceEvent([], { reason: 'new', source: main }).sources;
    state = applyLoadedSourceEvent(state, {
      reason: 'changed',
      source: { ...main, origin: 'program' },
    }).sources;
    expect(state).toHaveLength(1);
    expect(state[0]?.origin).toBe('program');

    state = applyLoadedSourceEvent(state, { reason: 'changed', source: lib }).sources;
    expect(state).toHaveLength(2);

    const unknown = applyLoadedSourceEvent(state, { reason: 'removed', source: internal });
    expect(unknown.sources).toHaveLength(2);
    expect(unknown.issues[0]?.code).toBe('unknown-removal');

    const removed = applyLoadedSourceEvent(state, { reason: 'removed', source: main });
    expect(removed.sources.map((s) => s.name)).toEqual(['util.ts']);
    expect(removed.issues).toEqual([]);
  });

  test('invalid event source is refused, state untouched', () => {
    const result = applyLoadedSourceEvent([main], {
      reason: 'new',
      source: { name: '', path: '/x' },
    });
    expect(result.sources).toEqual([main]);
    expect(result.issues.map((i) => i.code)).toContain('missing-name');
  });

  test('grouping: program first, origins alphabetical, presentation then name', () => {
    const groups = groupLoadedSources([
      internal,
      lib,
      { name: 'z.ts', path: '/app/z.ts' },
      { name: 'a.ts', path: '/app/a.ts', presentationHint: 'emphasize' },
      { name: 'm.ts', path: '/app/m.ts' },
    ]);
    expect(groups.map((g) => g.origin)).toEqual(['program', 'internal', 'module']);
    expect(groups[0]?.sources.map((s) => s.name)).toEqual(['a.ts', 'm.ts', 'z.ts']);
  });

  test('filter requires every token across name/path/origin', () => {
    const all = [main, internal, lib];
    expect(filterLoadedSources(all, '')).toHaveLength(3);
    expect(filterLoadedSources(all, 'UTIL module').map((s) => s.name)).toEqual(['util.ts']);
    expect(filterLoadedSources(all, 'internal run_main').map((s) => s.name)).toEqual([
      'internal/main/run_main_module',
    ]);
    expect(filterLoadedSources(all, 'main.ts module')).toEqual([]);
  });

  test('open target: adapter reference wins, path is a file, neither refuses', () => {
    expect(resolveLoadedSourceOpenTarget({ ...main, sourceReference: 9 })).toEqual({
      kind: 'adapter',
      sourceReference: 9,
      name: 'main.ts',
    });
    expect(resolveLoadedSourceOpenTarget(main)).toEqual({ kind: 'file', path: '/app/src/main.ts' });
    const refused = resolveLoadedSourceOpenTarget({ name: 'ghost' });
    expect(refused.kind).toBe('refused');
    if (refused.kind === 'refused') expect(refused.issue.code).toBe('not-openable');
  });

  test('counts split files, adapter-owned and not-openable', () => {
    expect(loadedSourceCounts([main, internal, lib, { name: 'ghost' }])).toEqual({
      total: 4,
      files: 2,
      adapterOwned: 1,
      notOpenable: 1,
    });
  });
});
