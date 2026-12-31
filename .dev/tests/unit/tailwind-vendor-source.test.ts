import { describe, expect, test } from 'bun:test';
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const clientSrc = path.join(root, 'packages/client/src');
const vendorDirs = ['components/hairline', 'components/react-bits'];

/**
 * Tailwind vendor-scan rule (.agents/AGENTS.md, Performance):
 * Tailwind scans vendor dirs by default, so hairline/react-bits are
 * `@source not` in index.css with an explicit `@source` line for
 * each used component. The failure mode is silent: a used vendor
 * component without its line keeps its markup but loses every
 * Tailwind class only it uses, because the excluded dir is never
 * scanned. This gate is the mechanical half: the set of vendor
 * files reachable from app code (direct imports plus the vendor
 * files they pull in) that carry `className` markup is exactly
 * the set index.css sources explicitly — no used component
 * unscanned, no stale line scanning a component nothing reaches.
 */

function resolveImport(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith('@/')) {
    base = path.join(clientSrc, specifier.slice(2));
  } else if (specifier.startsWith('.')) {
    base = path.resolve(path.dirname(fromFile), specifier);
  } else {
    return null;
  }
  for (const candidate of [
    `${base}.tsx`,
    `${base}.ts`,
    path.join(base, 'index.tsx'),
    path.join(base, 'index.ts'),
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const resolved: string[] = [];
  for (const match of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
    const target = match[1] ? resolveImport(file, match[1]) : null;
    if (target) resolved.push(target);
  }
  return resolved;
}

function isVendor(file: string): boolean {
  const relative = path.relative(clientSrc, file);
  return vendorDirs.some((dir) => relative === dir || relative.startsWith(`${dir}${path.sep}`));
}

/** Vendor files app code reaches, following vendor-to-vendor imports. */
function reachableVendorFiles(): Set<string> {
  const reachable = new Set<string>();
  const queue: string[] = [];
  for (const relative of globSync('**/*.{ts,tsx}', { cwd: clientSrc })) {
    const file = path.join(clientSrc, relative);
    if (isVendor(file)) continue;
    for (const target of importsOf(file)) {
      if (isVendor(target)) queue.push(target);
    }
  }
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (reachable.has(file)) continue;
    reachable.add(file);
    for (const target of importsOf(file)) {
      if (isVendor(target)) queue.push(target);
    }
  }
  return reachable;
}

function sourcedFiles(): { excluded: string[]; explicit: string[] } {
  const css = readFileSync(path.join(clientSrc, 'index.css'), 'utf8');
  const excluded: string[] = [];
  const explicit: string[] = [];
  for (const match of css.matchAll(/@source\s+(not\s+)?"([^"]+)"/g)) {
    const target = path.resolve(clientSrc, match[2] ?? '');
    (match[1] ? excluded : explicit).push(target);
  }
  return { excluded, explicit };
}

function carriesClassName(file: string): boolean {
  return /\bclassName\s*=/.test(readFileSync(file, 'utf8'));
}

function relative(file: string): string {
  return path.relative(clientSrc, file);
}

describe('tailwind vendor @source gate', () => {
  test('both vendor dirs are excluded from the default scan', () => {
    const { excluded, explicit } = sourcedFiles();
    expect(excluded.map(relative).sort()).toEqual([...vendorDirs].sort());
    expect(explicit.length).toBeGreaterThan(0);
  });

  test('every reachable class-bearing vendor file is sourced explicitly', () => {
    const { explicit } = sourcedFiles();
    const sourced = new Set(explicit);
    const classBearing = [...reachableVendorFiles()].filter(carriesClassName);
    expect(classBearing.length).toBeGreaterThan(0);
    const unscanned = classBearing
      .filter((file) => !sourced.has(file))
      .map(relative)
      .sort();
    expect(unscanned).toEqual([]);
  });

  test('every explicit @source line names a reachable class-bearing file', () => {
    const { explicit } = sourcedFiles();
    const reachable = reachableVendorFiles();
    const vendorExplicit = explicit.filter((file) => isVendor(file));
    const stale = vendorExplicit
      .filter((file) => !existsSync(file) || !reachable.has(file) || !carriesClassName(file))
      .map(relative)
      .sort();
    expect(stale).toEqual([]);
    // Extracted shell/plugin component trees are sourced as whole
    // directories so their classes scan; the set is exact.
    const dirs = explicit
      .filter((file) => !isVendor(file))
      .map((file) => path.relative(root, file))
      .sort();
    expect(dirs).toEqual([
      'packages/lib/src/components',
      'plugins/diagram/components',
      'plugins/document/components',
      'plugins/image/components',
      'plugins/layout/components',
      'plugins/sheet/components',
      'plugins/vector/components',
    ]);
    for (const dir of dirs) expect(existsSync(path.join(root, dir))).toBe(true);
  });
});
