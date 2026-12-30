import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@dockflow/lib/parse-yaml';
import { stringifyYaml } from '@dockflow/lib/stringify-yaml';
import { parseYaml as shimParseYaml } from '@/lib/parse-yaml';

/** Shared-core YAML helpers (PLAN row 38): canonical in @dockflow/lib,
 * client path is a re-export shim with identical behaviour. */
describe('@dockflow/lib yaml helpers', () => {
  test('round-trips a document through stringify and parse', () => {
    const value = { name: 'dockflow', counts: [1, 2, 3], nested: { enabled: true } };
    expect(parseYaml<typeof value>(stringifyYaml(value))).toEqual(value);
  });

  test('pre-parsed documents pass through unchanged (Bun .yaml imports)', () => {
    const parsed = { sections: [] };
    expect(parseYaml(parsed)).toBe(parsed);
  });

  test('duplicate map keys throw instead of last-wins', () => {
    expect(() => parseYaml('a: 1\na: 2\n')).toThrow();
  });

  test('client shim re-exports the canonical parser', () => {
    expect(shimParseYaml).toBe(parseYaml);
  });
});
