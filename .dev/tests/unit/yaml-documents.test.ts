import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseAllDocuments } from 'yaml';
import { parseYaml } from '@/lib/parse-yaml';
import { stringifyYaml } from '@/lib/stringify-yaml';

const SKIP_DIRS = new Set(['.git', '.postgres-data', 'coverage', 'dist', 'node_modules']);

function yamlFiles(dir: string, root: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) found.push(...yamlFiles(path.join(dir, entry.name), root));
    } else if (/\.ya?ml$/.test(entry.name)) {
      found.push(path.relative(root, path.join(dir, entry.name)));
    }
  }
  return found;
}

describe('yaml documents', () => {
  test('round-trips nested config shapes', () => {
    const value = {
      id: 'dockflow',
      stack: ['layout', 'color'],
      settings: { 'general.language': 'en', 'appearance.zoom': 1.25, on: true, none: null },
      nested: [{ key: 'a:b', list: [1, 2, 3] }],
    };
    expect(parseYaml<typeof value>(stringifyYaml(value))).toEqual(value);
  });

  test('stringify ends with a newline and keeps long strings unwrapped', () => {
    const text = stringifyYaml({ description: 'x'.repeat(200) });
    expect(text.endsWith('\n')).toBe(true);
    expect(text.split('\n')).toHaveLength(2);
  });

  test('parse throws on invalid yaml', () => {
    expect(() => parseYaml('a: [1,\n')).toThrow();
  });

  test('parse throws on duplicate map keys', () => {
    expect(() => parseYaml('a: 1\na: 2\n')).toThrow(/Map keys must be unique/);
  });

  // Gate (2026-12-28): a union merge fused two settings.yaml fields into
  // one map with duplicate description/label keys; the Settings panel
  // crashed at runtime because nothing parsed repo YAML in CI. Every
  // YAML file in the repo must parse with unique keys.
  test('every repo yaml file parses with unique map keys', () => {
    const root = path.resolve(import.meta.dir, '../../..');
    const files = yamlFiles(root, root).sort();
    expect(new Set(files).size).toBe(files.length);
    expect(files).toContain('settings.yaml');
    const failures: string[] = [];
    for (const file of files) {
      const yamlText = readFileSync(path.join(root, file), 'utf8');
      for (const doc of parseAllDocuments(yamlText, { uniqueKeys: true })) {
        for (const error of doc.errors) {
          const line = error.linePos?.[0]?.line;
          failures.push(`${file}${line ? `:${line}` : ''} ${error.message.split('\n')[0]}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
