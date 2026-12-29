import type { SearchEditorSpec } from './search-editor-spec';

/** Tab title for a search editor: the query, or a plain label when blank. */
export function searchEditorTitle(spec: SearchEditorSpec): string {
  const query = spec.query.trim();
  return query ? `Search: ${query.slice(0, 40)}` : 'Search';
}
