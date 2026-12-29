import { SEARCH_ENGINES } from './search-engines';

export function searchUrl(query: string, engine = 'duckduckgo'): string {
  const template = SEARCH_ENGINES[engine]?.template ?? SEARCH_ENGINES.duckduckgo?.template ?? '';
  return template.replace('%s', encodeURIComponent(query));
}
