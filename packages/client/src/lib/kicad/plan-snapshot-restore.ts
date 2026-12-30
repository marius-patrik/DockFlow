import { hashProjectText } from './hash-project-text';
import type { ProjectFileText, VersionSnapshot } from './project-lifecycle';

/** Restore plan: which files change, appear, or disappear vs current. */
export function planSnapshotRestore(
  snapshot: VersionSnapshot,
  current: ProjectFileText[],
): { changed: string[]; added: string[]; removed: string[]; unchanged: string[] } {
  const currentByPath = new Map(current.map((file) => [file.path, hashProjectText(file.text)]));
  const snapshotPaths = new Set(snapshot.files.map((file) => file.path));
  const changed: string[] = [];
  const added: string[] = [];
  const unchanged: string[] = [];
  for (const file of snapshot.files) {
    const hash = currentByPath.get(file.path);
    if (hash === undefined) added.push(file.path);
    else if (hash !== file.hash) changed.push(file.path);
    else unchanged.push(file.path);
  }
  const removed = current.map((file) => file.path).filter((path) => !snapshotPaths.has(path));
  return { changed, added, removed, unchanged };
}
