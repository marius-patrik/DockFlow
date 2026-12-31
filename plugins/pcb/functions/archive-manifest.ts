import type { ProjectFileEntry } from './project';
import { projectTree } from './project-tree';

/** Archive manifest: which files belong in a project zip, with sizes. */
export function archiveManifest(
  files: Array<{ path: string; text: string }>,
): Array<{ path: string; kind: ProjectFileEntry['kind']; bytes: number }> {
  return projectTree(files.map((f) => f.path)).map((entry) => ({
    ...entry,
    bytes: new TextEncoder().encode(files.find((f) => f.path === entry.path)?.text ?? '').length,
  }));
}
