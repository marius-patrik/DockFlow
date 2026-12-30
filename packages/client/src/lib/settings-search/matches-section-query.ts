import { normalizeSettingSearchText } from './normalize-setting-search-text';
import { queryTokens } from './query-tokens';
import type { SearchableSettingSection } from './setting-search-types';
import { SECTION_SYNONYMS } from './setting-synonyms';
import { tokenMatchesHaystack } from './token-matches-haystack';

/**
 * True when every query token appears in the section's identity
 * (id, title, curated synonyms). The description is deliberately
 * excluded: callers treat a section match as "show/suggest the whole
 * section", and incidental description words ("git" in Workspace,
 * "gateway" in Agent, "json" in Video) would surface every field in
 * the section instead of narrowing to the fields that match.
 * Subtopic concepts belong in SETTING_SYNONYMS, not here.
 */
export function matchesSectionQuery(section: SearchableSettingSection, query: string): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return true;
  const haystack = normalizeSettingSearchText(
    [section.id, section.title, SECTION_SYNONYMS[section.id] ?? ''].join(' '),
  );
  return tokens.every((token) => tokenMatchesHaystack(token, haystack));
}
