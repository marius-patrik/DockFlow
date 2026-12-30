import { KIND_BY_EXT, type ProjectFileEntry } from './project';

export function classifyProjectFile(path: string): ProjectFileEntry {
  for (const [pattern, kind] of KIND_BY_EXT) {
    if (pattern.test(path)) return { path, kind };
  }
  return { path, kind: 'other' };
}
