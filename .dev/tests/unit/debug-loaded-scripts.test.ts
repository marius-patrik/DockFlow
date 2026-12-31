import { describe, expect, test } from 'bun:test';
import {
  applyLoadedScriptEvent,
  filterLoadedScripts,
  loadedScriptContentChanged,
  loadedScriptGroups,
  loadedScriptKey,
  normaliseLoadedScripts,
  planOpenLoadedScript,
  validateLoadedScript,
} from '../../../packages/client/src/lib/debug-loaded-scripts';

const main = { name: 'main.ts', path: '/ws/src/main.ts' };
const virtual = { name: 'node:internal/modules', sourceReference: 7, origin: 'node' };

describe('debug loaded scripts (PLAN 45)', () => {
  test('valid path and adapter-served sources pass validation', () => {
    expect(validateLoadedScript(main)).toEqual([]);
    expect(validateLoadedScript(virtual)).toEqual([]);
    expect(loadedScriptKey(main)).toBe('path:/ws/src/main.ts');
    expect(loadedScriptKey(virtual)).toBe('ref:7');
  });

  test('named issues: name, unopenable, reference, checksum', () => {
    expect(validateLoadedScript({ name: ' ', sourceReference: -1 }).map((i) => i.code)).toEqual([
      'missing-name',
      'invalid-source-reference',
      'unopenable-source',
    ]);
    expect(
      validateLoadedScript({
        ...main,
        checksums: [
          { algorithm: 'SHA256', checksum: 'xyz' },
          { algorithm: 'MD5', checksum: 'a'.repeat(32) },
          { algorithm: 'timestamp', checksum: '1700000000' },
        ],
      }).map((i) => i.code),
    ).toEqual(['invalid-checksum']);
  });

  test('events insert, change and remove by identity', () => {
    let state = applyLoadedScriptEvent([], { reason: 'new', source: main });
    expect(state).toEqual({ scripts: [main], issues: [] });
    state = applyLoadedScriptEvent(state.scripts, { reason: 'new', source: virtual });
    const renamed = { ...main, name: 'main (changed).ts' };
    state = applyLoadedScriptEvent(state.scripts, { reason: 'changed', source: renamed });
    expect(state.scripts).toEqual([renamed, virtual]);
    state = applyLoadedScriptEvent(state.scripts, { reason: 'removed', source: virtual });
    expect(state.scripts).toEqual([renamed]);
  });

  test('unknown changed/removed and invalid sources are named, state kept', () => {
    const changed = applyLoadedScriptEvent([main], { reason: 'changed', source: virtual });
    expect(changed.scripts).toEqual([main]);
    expect(changed.issues.map((i) => i.code)).toEqual(['unknown-changed-source']);
    const removed = applyLoadedScriptEvent([main], { reason: 'removed', source: virtual });
    expect(removed.scripts).toEqual([main]);
    expect(removed.issues.map((i) => i.code)).toEqual(['unknown-removed-source']);
    const invalid = applyLoadedScriptEvent([main], {
      reason: 'new',
      source: { name: 'ghost' },
    });
    expect(invalid.scripts).toEqual([main]);
    expect(invalid.issues.map((i) => i.code)).toEqual(['unopenable-source']);
  });

  test('duplicate new event replaces and is named; bad checksum alone still lists', () => {
    const dup = applyLoadedScriptEvent([main], {
      reason: 'new',
      source: { ...main, origin: 'workspace' },
    });
    expect(dup.scripts).toEqual([{ ...main, origin: 'workspace' }]);
    expect(dup.issues.map((i) => i.code)).toEqual(['duplicate-source']);
    const badChecksum = applyLoadedScriptEvent([], {
      reason: 'new',
      source: { ...main, checksums: [{ algorithm: 'SHA1', checksum: 'nope' }] },
    });
    expect(badChecksum.scripts).toHaveLength(1);
    expect(badChecksum.issues.map((i) => i.code)).toEqual(['invalid-checksum']);
  });

  test('loadedSources response normalises: invalid dropped, duplicates collapse', () => {
    const result = normaliseLoadedScripts([
      main,
      { name: 'ghost' },
      { ...main, name: 'main again.ts' },
      virtual,
    ]);
    expect(result.scripts).toEqual([{ ...main, name: 'main again.ts' }, virtual]);
    expect(result.issues.map((i) => i.code)).toEqual(['unopenable-source', 'duplicate-source']);
  });

  test('open plan: path wins, adapter source requests content, else refused', () => {
    expect(planOpenLoadedScript({ ...main, sourceReference: 3 })).toEqual({
      action: 'open-path',
      path: '/ws/src/main.ts',
    });
    expect(planOpenLoadedScript(virtual)).toEqual({
      action: 'request-source',
      request: { command: 'source', arguments: { source: virtual, sourceReference: 7 } },
    });
    expect(planOpenLoadedScript({ name: 'ghost', sourceReference: 0 })).toEqual({
      action: 'refuse',
      reason: 'unopenable-source',
    });
  });

  test('groups: workspace first, origins next, adapter last, deemphasised sink', () => {
    const groups = loadedScriptGroups([
      { name: 'internal.js', sourceReference: 9 },
      { name: 'lib.js', path: '/ws/node_modules/lib.js', presentationHint: 'deemphasize' },
      virtual,
      main,
    ]);
    expect(groups.map((g) => g.label)).toEqual(['workspace', 'node', 'adapter']);
    expect(groups[0]?.scripts.map((s) => s.name)).toEqual(['main.ts', 'lib.js']);
  });

  test('filter matches name, path and origin case-insensitively', () => {
    const scripts = [main, virtual];
    expect(filterLoadedScripts(scripts, 'MAIN')).toEqual([main]);
    expect(filterLoadedScripts(scripts, 'src/')).toEqual([main]);
    expect(filterLoadedScripts(scripts, 'node')).toEqual([virtual]);
    expect(filterLoadedScripts(scripts, '  ')).toEqual(scripts);
  });

  test('content change compares shared valid checksums, unknown is null', () => {
    const before = {
      ...main,
      checksums: [{ algorithm: 'SHA256' as const, checksum: 'a'.repeat(64) }],
    };
    const same = {
      ...main,
      checksums: [{ algorithm: 'SHA256' as const, checksum: 'A'.repeat(64) }],
    };
    const different = {
      ...main,
      checksums: [{ algorithm: 'SHA256' as const, checksum: 'b'.repeat(64) }],
    };
    expect(loadedScriptContentChanged(before, same)).toBe(false);
    expect(loadedScriptContentChanged(before, different)).toBe(true);
    expect(loadedScriptContentChanged(before, main)).toBeNull();
    expect(
      loadedScriptContentChanged(before, {
        ...main,
        checksums: [{ algorithm: 'SHA256', checksum: 'bad' }],
      }),
    ).toBeNull();
  });
});
