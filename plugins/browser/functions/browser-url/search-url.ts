import { SEARCH_ENGINES } from '@dockflow/plugin-browser/functions/browser-url/search-engines';

export function searchUrl(query: string, engine = 'duckduckgo'): string {
  const template = SEARCH_ENGINES[engine]?.template ?? SEARCH_ENGINES.duckduckgo?.template ?? '';
  return template.replace('%s', encodeURIComponent(query));
}
