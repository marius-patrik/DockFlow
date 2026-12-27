import { queryTokens } from './query-tokens';
import { settingSearchHaystack } from './setting-search-haystack';
import type { SearchableSettingField, SearchableSettingSection } from './setting-search-types';

/** True when every query token appears in the field's haystack. */
export function matchesSettingQuery(
  field: SearchableSettingField,
  section: SearchableSettingSection | undefined,
  query: string,
): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return true;
  const haystack = settingSearchHaystack(field, section);
  return tokens.every((token) => haystack.includes(token));
}
