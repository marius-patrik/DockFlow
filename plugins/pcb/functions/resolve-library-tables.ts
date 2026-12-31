import type { LibraryTableEntry } from './library-manager';

/** Project entries shadow global entries with the same nickname+kind. */
export function resolveLibraryTables(
  global: LibraryTableEntry[],
  project: LibraryTableEntry[],
): { effective: LibraryTableEntry[]; shadowed: LibraryTableEntry[] } {
  const projectKeys = new Set(project.map((entry) => `${entry.kind}:${entry.nickname}`));
  const shadowed = global.filter((entry) => projectKeys.has(`${entry.kind}:${entry.nickname}`));
  const effective = [
    ...global.filter((entry) => !projectKeys.has(`${entry.kind}:${entry.nickname}`)),
    ...project,
  ].sort((a, b) => a.kind.localeCompare(b.kind) || a.nickname.localeCompare(b.nickname));
  return { effective, shadowed };
}
