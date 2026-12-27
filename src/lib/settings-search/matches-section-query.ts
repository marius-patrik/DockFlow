import { normalizeSearchText } from '../palette/normalize-search-text';
import { queryTokens } from './query-tokens';
import type { SearchableSettingSection } from './setting-search-types';
import { SECTION_SYNONYMS } from './setting-synonyms';

/** True when every query token appears in the section's own text/synonyms. */
export function matchesSectionQuery(section: SearchableSettingSection, query: string): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(
    [section.title, section.description ?? '', SECTION_SYNONYMS[section.id] ?? ''].join(' '),
  );
  return tokens.every((token) => haystack.includes(token));
}
