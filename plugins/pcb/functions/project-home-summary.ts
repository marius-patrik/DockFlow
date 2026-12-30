import type { ProjectFileEntry } from './project';
import { projectTree } from './project-tree';

export function projectHomeSummary(paths: string[]): {
  total: number;
  counts: Record<ProjectFileEntry['kind'], number>;
  hasSchematic: boolean;
  hasBoard: boolean;
  hasProject: boolean;
} {
  const counts = {
    project: 0,
    'project-local': 0,
    schematic: 0,
    board: 0,
    'symbol-library': 0,
    footprint: 0,
    'design-rules': 0,
    worksheet: 0,
    output: 0,
    notes: 0,
    other: 0,
  } satisfies Record<ProjectFileEntry['kind'], number>;
  for (const entry of projectTree([...new Set(paths)])) counts[entry.kind] += 1;
  return {
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
    counts,
    hasSchematic: counts.schematic > 0,
    hasBoard: counts.board > 0,
    hasProject: counts.project > 0,
  };
}
