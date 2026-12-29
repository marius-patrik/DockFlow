/**
 * Source-text contract tests read a module by path; after the god-file
 * splits many modules are a barrel re-exporting declaration parts from
 * a same-stem directory (foo.tsx + foo/part-*.tsx) or sibling section
 * files (TypePanel.tsx + type-panel-sections-*.tsx). Reading only the
 * barrel sees none of the implementation, so append every part file
 * plus same-directory relative imports (bounded depth).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const MAX_DEPTH = 2;

function resolveImport(fromFile: string, specifier: string): string | null {
  const base = path.resolve(path.dirname(fromFile), specifier);
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile() && /\.(ts|tsx)$/.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function readSourceWithParts(rootRelativePath: string): string {
  const root = path.join(import.meta.dir, '../../..');
  const file = path.join(root, rootRelativePath);
  const visited = new Set<string>();
  let text = '';

  const append = (target: string, depth: number) => {
    if (visited.has(target)) return;
    visited.add(target);
    const source = readFileSync(target, 'utf8');
    text += `\n${source}`;
    const stemDir = target.replace(/\.[^.]+$/, '');
    if (existsSync(stemDir) && statSync(stemDir).isDirectory()) {
      const parts = readdirSync(stemDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.(ts|tsx)$/.test(entry.name))
        .map((entry) => path.join(entry.parentPath, entry.name))
        .sort();
      for (const part of parts) append(part, depth);
    }
    if (depth >= MAX_DEPTH) return;
    for (const match of source.matchAll(/(?:from\s+|import\s+)['"](\.[^'"]+)['"]/g)) {
      const resolved = resolveImport(target, match[1] as string);
      // Only same-directory siblings: split sections live beside the
      // barrel; shared components elsewhere stay out of the contract.
      if (!resolved || path.dirname(resolved) !== path.dirname(target)) continue;
      // Follow split sections, not shared siblings: barrel/composer
      // files may pull anything beside them; large implementation
      // files only pull stem-prefixed siblings (WysiwygEditorBars,
      // DocumentWorkspaceDialogs), never e.g. NumberField's definition.
      const stem = path.basename(target).replace(/\.[^.]+$/, '');
      const sibling = path.basename(resolved).replace(/\.[^.]+$/, '');
      const kebab = stem.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
      const stemCore = stem.replace(/(Panel|Editor|Sidebar|Pane)$/, '');
      if (
        source.length < 1500 ||
        sibling.startsWith(stem) ||
        (stemCore.length >= 4 && sibling.startsWith(stemCore)) ||
        sibling.toLowerCase().startsWith(kebab)
      ) {
        append(resolved, depth + 1);
      }
    }
  };

  append(file, 0);
  return text;
}
