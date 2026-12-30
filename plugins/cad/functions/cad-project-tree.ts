import type { CadLibraryEntry } from './documents';

/** Project/folder tree summary for the library browser. */
export function cadProjectTree(entries: CadLibraryEntry[]): Array<{
  project: string;
  archived: boolean;
  folders: string[];
  designCount: number;
}> {
  const projects = new Map<string, { archived: boolean; folders: Set<string>; count: number }>();
  for (const entry of entries) {
    if (entry.meta.trashedAt) continue;
    const project = entry.meta.project || 'Untitled project';
    const bucket = projects.get(project) ?? { archived: false, folders: new Set(), count: 0 };
    bucket.archived = bucket.archived || entry.meta.projectArchived;
    if (entry.meta.folder) bucket.folders.add(entry.meta.folder);
    bucket.count += 1;
    projects.set(project, bucket);
  }
  return [...projects.entries()]
    .map(([project, bucket]) => ({
      project,
      archived: bucket.archived,
      folders: [...bucket.folders].sort(),
      designCount: bucket.count,
    }))
    .sort((a, b) => a.project.localeCompare(b.project));
}
