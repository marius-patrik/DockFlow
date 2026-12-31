import type { ProjectFileEntry } from './project';
import {
  GROUP_OF_KIND,
  GROUP_ORDER,
  type ProjectTreeGroup,
  type ProjectTreeGroupId,
} from './project-home';
import { projectTree } from './project-tree';

/** Classified project files grouped for the project-home tree view. */
export function projectTreeGroups(paths: string[]): ProjectTreeGroup[] {
  const groups = new Map<ProjectTreeGroupId, ProjectFileEntry[]>(GROUP_ORDER.map((id) => [id, []]));
  for (const entry of projectTree([...new Set(paths)])) {
    groups.get(GROUP_OF_KIND[entry.kind])?.push(entry);
  }
  return GROUP_ORDER.map((id) => ({ id, entries: groups.get(id) ?? [] })).filter(
    (group) => group.entries.length > 0,
  );
}
