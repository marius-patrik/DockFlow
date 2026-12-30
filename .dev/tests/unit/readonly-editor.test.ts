import { describe, expect, test } from 'bun:test';
import { isReadonlyPath } from '../../../packages/client/src/lib/is-readonly-path';
import { toggleReadonlyPath } from '../../../packages/client/src/lib/toggle-readonly-path';

describe('toggleReadonlyPath', () => {
  test('clean file becomes readonly, then writable again', () => {
    const on = toggleReadonlyPath([], 'packages/client/src/a.ts', false);
    expect(on).toEqual({ paths: ['packages/client/src/a.ts'], changed: true, refusal: null });
    const off = toggleReadonlyPath(on.paths, 'packages/client/src/a.ts', false);
    expect(off).toEqual({ paths: [], changed: true, refusal: null });
  });
  test('dirty file refuses to become readonly', () => {
    const result = toggleReadonlyPath(
      ['packages/client/src/b.ts'],
      'packages/client/src/a.ts',
      true,
    );
    expect(result).toEqual({
      paths: ['packages/client/src/b.ts'],
      changed: false,
      refusal: 'dirty',
    });
  });
  test('readonly file can always become writable, even if dirty flag lingers', () => {
    const result = toggleReadonlyPath(
      ['packages/client/src/a.ts'],
      'packages/client/src/a.ts',
      true,
    );
    expect(result.changed).toBe(true);
    expect(result.paths).toEqual([]);
  });
  test('input list is not mutated', () => {
    const input = ['packages/client/src/b.ts'];
    toggleReadonlyPath(input, 'packages/client/src/a.ts', false);
    expect(input).toEqual(['packages/client/src/b.ts']);
  });
});

describe('isReadonlyPath', () => {
  test('matches only listed paths', () => {
    expect(isReadonlyPath(['packages/client/src/a.ts'], 'packages/client/src/a.ts')).toBe(true);
    expect(isReadonlyPath(['packages/client/src/a.ts'], 'packages/client/src/b.ts')).toBe(false);
    expect(isReadonlyPath(['packages/client/src/a.ts'], null)).toBe(false);
  });
});
