import { isExcludedPath } from '@dockflow/lib/workbench-options/match-files-exclude';
import type { FileAssociation } from './parse-file-associations';

/**
 * Language id associated with a workspace-relative path, or null.
 * Glob semantics match `files.exclude`; later entries win.
 */
export function associatedLanguage(
  path: string,
  associations: readonly FileAssociation[],
): string | null {
  let language: string | null = null;
  for (const association of associations) {
    if (isExcludedPath(path, [association.pattern])) language = association.language;
  }
  return language;
}
