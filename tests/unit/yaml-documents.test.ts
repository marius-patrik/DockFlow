import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { stringifyYaml } from '@/lib/stringify-yaml';

describe('yaml documents', () => {
  test('round-trips nested config shapes', () => {
    const value = {
      id: 'dockflow',
      stack: ['layout', 'color'],
      settings: { 'general.language': 'en', 'appearance.zoom': 1.25, on: true, none: null },
      nested: [{ key: 'a:b', list: [1, 2, 3] }],
    };
    expect(parseYaml(stringifyYaml(value))).toEqual(value);
  });

  test('stringify ends with a newline and keeps long strings unwrapped', () => {
    const text = stringifyYaml({ description: 'x'.repeat(200) });
    expect(text.endsWith('\n')).toBe(true);
    expect(text.split('\n')).toHaveLength(2);
  });

  test('parse throws on invalid yaml', () => {
    expect(() => parseYaml('a: [1,\n')).toThrow();
  });
});
