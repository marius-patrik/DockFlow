import { hashProjectText } from './hash-project-text';
import type { ProjectFileText, VersionSnapshot } from './project-lifecycle';

/** Snapshot the current project files as a restorable version. */
export function makeSnapshot(
  files: ProjectFileText[],
  label: string,
  now: number,
): VersionSnapshot {
  const entries = files
    .map((file) => ({
      path: file.path,
      hash: hashProjectText(file.text),
      bytes: new TextEncoder().encode(file.text).length,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return {
    id: hashProjectText(entries.map((entry) => `${entry.path}:${entry.hash}`).join('\n')),
    label: label.trim() || new Date(now).toISOString(),
    createdAt: now,
    files: entries,
  };
}
