import { classifyProjectFile } from './classify-project-file';
import type { ProjectFileEntry } from './project';

export function projectTree(paths: string[]): ProjectFileEntry[] {
  const order: ProjectFileEntry['kind'][] = [
    'project',
    'schematic',
    'board',
    'symbol-library',
    'footprint',
    'design-rules',
    'worksheet',
    'project-local',
    'output',
    'notes',
    'other',
  ];
  return paths
    .map(classifyProjectFile)
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.path.localeCompare(b.path));
}
