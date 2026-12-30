import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const subsetPath = 'packages/client/src/lib/brand-icons.ts';

/**
 * Barrel-import rule (.agents/AGENTS.md, Performance): `simple-icons`
 * pulls its whole icon set (~3,478 icons) into the bundle, so brand
 * icons come from the generated subset in
 * `packages/client/src/lib/brand-icons.ts`. This gate is the
 * mechanical half of that rule: runtime source imports brand icons
 * through the subset module, and every name a consumer imports from
 * the subset is an export the subset actually provides (registry ↔
 * consumer sync, so a regenerated subset cannot silently drop an
 * icon a surface still uses). A bare mention of the package name in
 * a comment is not an import and stays legal.
 */
describe('brand icons subset gate', () => {
  test('runtime source reaches simple-icons only through the subset module', () => {
    const files = globSync('packages/*/src/**/*.{ts,tsx}', { cwd: root });
    expect(files.length).toBeGreaterThan(0);
    const direct: string[] = [];
    let subsetConsumers = 0;
    for (const file of files) {
      const text = readFileSync(path.join(root, file), 'utf8');
      for (const match of text.matchAll(
        /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"](simple-icons(?:\/[^'"]*)?)['"]/g,
      )) {
        direct.push(`${file}: ${match[1]}`);
      }
      if (/from\s+'[^']*brand-icons'/.test(text)) subsetConsumers += 1;
    }
    // The subset route is the one in use, and it is the only route.
    expect(subsetConsumers).toBeGreaterThan(0);
    expect(direct).toEqual([]);
  });

  test('every brand icon a consumer imports is exported by the subset', () => {
    const subset = readFileSync(path.join(root, subsetPath), 'utf8');
    const exports = new Set(
      [...subset.matchAll(/^export (?:const|interface|type|function|class) (\w+)/gm)].map(
        (match) => match[1],
      ),
    );
    expect(exports.size).toBeGreaterThan(0);

    const imported = new Map<string, string[]>();
    for (const file of globSync('packages/client/src/**/*.{ts,tsx}', { cwd: root })) {
      const text = readFileSync(path.join(root, file), 'utf8');
      for (const match of text.matchAll(
        /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+'[^']*brand-icons'/g,
      )) {
        for (const entry of (match[1] ?? '').split(',')) {
          const name = entry
            .trim()
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0]
            ?.trim();
          if (name) imported.set(name, [...(imported.get(name) ?? []), file]);
        }
      }
    }
    expect(imported.size).toBeGreaterThan(0);
    const unresolved = [...imported.entries()]
      .filter(([name]) => !exports.has(name))
      .map(([name, files]) => `${name} (${files.join(', ')})`);
    expect(unresolved).toEqual([]);
  });
});
