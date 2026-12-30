import { queryTokens } from './query-tokens';
import { settingSearchHaystack } from './setting-search-haystack';
import type { SearchableSettingField, SearchableSettingSection } from './setting-search-types';
import { tokenMatchesHaystack } from './token-matches-haystack';

/** True when every query token matches the field's haystack (one typo allowed). */
export function matchesSettingQuery(
  field: SearchableSettingField,
  section: SearchableSettingSection | undefined,
  query: string,
): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return true;
  const haystack = settingSearchHaystack(field, section);
  return tokens.every((token) => tokenMatchesHaystack(token, haystack));
}
