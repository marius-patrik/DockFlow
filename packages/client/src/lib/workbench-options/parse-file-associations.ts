/**
 * `files.associations`: comma-separated `pattern=language` pairs mapping
 * file globs to editor language ids (VS Code uses an object; Dockflow
 * settings are scalar, like `files.exclude`). Junk entries are dropped.
 */
export interface FileAssociation {
  pattern: string;
  language: string;
}

export function parseFileAssociations(value: unknown): FileAssociation[] {
  if (typeof value !== 'string') return [];
  const associations: FileAssociation[] = [];
  for (const entry of value.split(',')) {
    const eq = entry.indexOf('=');
    if (eq <= 0) continue;
    const pattern = entry.slice(0, eq).trim().replace(/^\.\//, '');
    const language = entry
      .slice(eq + 1)
      .trim()
      .toLowerCase();
    if (!pattern || !/^[a-z0-9][a-z0-9-]*$/.test(language)) continue;
    associations.push({ pattern, language });
  }
  return associations.slice(0, 64);
}
