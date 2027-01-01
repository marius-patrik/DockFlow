import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * lucide-animated ships one ~1.4 MB barrel (440+ icons) and rspack does
 * not tree-shake it: a `sideEffects: false` rule proved ineffective
 * (2026-12-28: 437/440 icon names retained in the bundle). Same cure as
 * simple-icons -> brand-icons.ts: bundle only the icons the source
 * actually imports. The subset is generated at rsbuild config load
 * from the installed package — each icon block in the dist bundle is
 * self-contained with aliased imports — and aliased over the package
 * name; types still resolve from the package. Adding a new animated
 * icon needs a dev restart so the scan picks it up; a missing export
 * fails loudly at config load, never silently at runtime.
 */

/** Icon names imported (value imports only) from lucide-animated. */
export function usedAnimatedIcons(sources: Iterable<string>): Set<string> {
  const used = new Set<string>();
  for (const text of sources) {
    if (/import\s+\*\s+as\s+\w+\s+from\s*['"]lucide-animated['"]/.test(text)) {
      throw new Error(
        'lucide-animated subset: namespace import cannot be subset; import icons by name',
      );
    }
    for (const match of text.matchAll(
      /(?:import|export)\s+(type\s+)?\{([^}]+)\}\s*from\s*['"]lucide-animated['"]/g,
    )) {
      if (match[1]) continue; // `import type { ... }` ships no runtime code
      for (const entry of (match[2] ?? '').split(',')) {
        const trimmed = entry.trim();
        if (/^type\s+/.test(trimmed)) continue; // inline type-only entry
        const name = trimmed.split(/\s+as\s+/)[0]?.trim();
        if (name) used.add(name);
      }
    }
  }
  return used;
}

/** Subset module source: exactly the used icon blocks, re-exported. */
export function buildAnimatedIconSubset(pkgSource: string, used: ReadonlySet<string>): string {
  const exportStart = pkgSource.lastIndexOf('\nexport {');
  if (exportStart < 0) {
    throw new Error('lucide-animated subset: no export block; package shape changed');
  }
  const exportBlock = pkgSource.slice(exportStart);
  const varForExport = new Map<string, string>();
  for (const match of exportBlock.matchAll(
    /^\s*([A-Za-z0-9_]+)(?:\s+as\s+([A-Za-z0-9_]+))?,?$/gm,
  )) {
    if (match[1]) varForExport.set(match[2] ?? match[1], match[1]);
  }
  const starts = [...pkgSource.matchAll(/^\/\/ src\/icons\/[A-Za-z0-9]+\.tsx$/gm)];
  const blockForVar = new Map<string, string>();
  starts.forEach((match, index) => {
    const end = starts[index + 1]?.index ?? exportStart;
    const text = pkgSource.slice(match.index, end);
    // Every icon block ends `<var>.displayName = "<var>"`; the var is
    // not always the export name (FILE_TEXT -> FileTextIcon,
    // RotateCCWIcon -> RotateCcwIcon), so key blocks by var. The first
    // icon's prelude (shared imports + cn) precedes its block marker
    // repeat and is not part of any block; cn is re-declared below.
    const varName = text.match(/^([A-Za-z0-9_]+)\.displayName = /m)?.[1];
    if (varName && !blockForVar.has(varName)) blockForVar.set(varName, text);
  });
  const parts = ['function cn(...classes) { return classes.filter(Boolean).join(" "); }'];
  const exportsList: string[] = [];
  for (const name of [...used].sort()) {
    const varName = varForExport.get(name);
    const block = varName ? blockForVar.get(varName) : undefined;
    if (!varName || !block) {
      throw new Error(`lucide-animated subset: cannot extract ${name}; package shape changed`);
    }
    parts.push(block);
    exportsList.push(varName === name ? name : `${varName} as ${name}`);
  }
  parts.push(`export { ${exportsList.join(', ')} };`);
  return parts.join('\n');
}

/**
 * Scan packages/ + plugins/ for lucide-animated imports, generate the
 * subset under packages/client/node_modules/.cache, and return its path for the
 * rsbuild alias. Fails closed when the package is not installed.
 */
export function animatedIconSubsetPath(root: string): string {
  const sources: string[] = [];
  for (const file of [
    ...globSync('packages/**/*.{ts,tsx}', { cwd: root }),
    ...globSync('plugins/**/*.{ts,tsx}', { cwd: root }),
  ]) {
    if (file.includes('node_modules')) continue;
    sources.push(readFileSync(path.join(root, file), 'utf8'));
  }
  const used = usedAnimatedIcons(sources);
  const candidates = [
    'node_modules/lucide-animated/dist/index.js',
    'packages/client/node_modules/lucide-animated/dist/index.js',
    'packages/lib/node_modules/lucide-animated/dist/index.js',
  ];
  const pkgPath = candidates
    .map((candidate) => path.join(root, candidate))
    .find((candidate) => existsSync(candidate));
  if (!pkgPath) {
    throw new Error('lucide-animated subset: package not installed (run bun install)');
  }
  const subset = buildAnimatedIconSubset(readFileSync(pkgPath, 'utf8'), used);
  // The generated blocks import motion/react + react; only
  // packages/client declares motion, so the subset must live under
  // its node_modules for rspack to resolve those bare specifiers
  // (root node_modules/.cache cannot in a fresh workspace install).
  const outDir = path.join(root, 'packages/client/node_modules/.cache/dockflow');
  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'lucide-animated-subset.js');
  writeFileSync(outFile, subset);
  return outFile;
}
