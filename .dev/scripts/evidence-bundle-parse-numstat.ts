import type { BundleFile } from './evidence-bundle';

export function parseNumstat(text: string): BundleFile[] {
  const files: BundleFile[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const [added, deleted, ...rest] = line.split('\t');
    const rawPath = rest.join('\t');
    if (!rawPath) continue;
    // Renames arrive as "old => new" or "dir/{old => new}/file".
    const path = rawPath.includes(' => ')
      ? rawPath
          .replace(/\{[^{}]* => ([^{}]*)\}/, '$1')
          .replace(/^.* => /, '')
          .replace(/\/\//g, '/')
      : rawPath;
    files.push({
      path,
      added: added === '-' ? 0 : Number(added) || 0,
      deleted: deleted === '-' ? 0 : Number(deleted) || 0,
    });
  }
  return files;
}
