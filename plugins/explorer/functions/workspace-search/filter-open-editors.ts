import type { SearchMatchResult } from './search-options';

/**
 * Restrict results to files with an open editor tab (VS Code "search in
 * open editors only"). Paths compare exactly — both sides are
 * workspace-relative paths from the same root.
 */
export function filterOpenEditors(
  results: SearchMatchResult[],
  openFiles: readonly string[],
): SearchMatchResult[] {
  const open = new Set(openFiles);
  return results.filter((result) => open.has(result.path));
}
