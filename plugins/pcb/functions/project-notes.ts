import { classifyProjectFile } from './classify-project-file';
import type { ProjectFileText } from './project-lifecycle';

/** Project notes / README for the project home. */
export function projectNotes(files: ProjectFileText[]): { path: string; text: string } | null {
  const notes = files
    .filter((file) => classifyProjectFile(file.path).kind === 'notes')
    .sort((a, b) => a.path.localeCompare(b.path));
  const first = notes[0];
  return first ? { path: first.path, text: first.text.slice(0, 20_000) } : null;
}
