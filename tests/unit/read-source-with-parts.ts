/**
 * Source-text contract tests read a module by path; after the god-file
 * splits many modules are a barrel re-exporting declaration parts from
 * a same-stem directory (foo.tsx + foo/part-*.tsx). Reading only the
 * barrel sees none of the implementation, so append every part file.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function readSourceWithParts(rootRelativePath: string): string {
  const root = path.join(import.meta.dir, '../..');
  const file = path.join(root, rootRelativePath);
  let text = readFileSync(file, 'utf8');
  const stemDir = file.replace(/\.[^.]+$/, '');
  if (existsSync(stemDir)) {
    const parts = readdirSync(stemDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(ts|tsx)$/.test(entry.name))
      .map((entry) => path.join(entry.parentPath, entry.name))
      .sort();
    for (const part of parts) text += `\n${readFileSync(part, 'utf8')}`;
  }
  return text;
}
