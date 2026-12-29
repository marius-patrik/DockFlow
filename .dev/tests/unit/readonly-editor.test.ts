import { describe, expect, test } from 'bun:test';
import { isReadonlyPath, toggleReadonlyPath } from '../../../src/lib/readonly-editor';

describe('toggleReadonlyPath', () => {
  test('clean file becomes readonly, then writable again', () => {
    const on = toggleReadonlyPath([], 'src/a.ts', false);
    expect(on).toEqual({ paths: ['src/a.ts'], changed: true, refusal: null });
    const off = toggleReadonlyPath(on.paths, 'src/a.ts', false);
    expect(off).toEqual({ paths: [], changed: true, refusal: null });
  });
  test('dirty file refuses to become readonly', () => {
    const result = toggleReadonlyPath(['src/b.ts'], 'src/a.ts', true);
    expect(result).toEqual({ paths: ['src/b.ts'], changed: false, refusal: 'dirty' });
  });
  test('readonly file can always become writable, even if dirty flag lingers', () => {
    const result = toggleReadonlyPath(['src/a.ts'], 'src/a.ts', true);
    expect(result.changed).toBe(true);
    expect(result.paths).toEqual([]);
  });
  test('input list is not mutated', () => {
    const input = ['src/b.ts'];
    toggleReadonlyPath(input, 'src/a.ts', false);
    expect(input).toEqual(['src/b.ts']);
  });
});

describe('isReadonlyPath', () => {
  test('matches only listed paths', () => {
    expect(isReadonlyPath(['src/a.ts'], 'src/a.ts')).toBe(true);
    expect(isReadonlyPath(['src/a.ts'], 'src/b.ts')).toBe(false);
    expect(isReadonlyPath(['src/a.ts'], null)).toBe(false);
  });
});
