import { normalizeSettingSearchText } from './normalize-setting-search-text';
import { queryTokens } from './query-tokens';
import { settingSearchHaystack } from './setting-search-haystack';
import type { SearchableSettingField, SearchableSettingSection } from './setting-search-types';
import { SETTING_SYNONYMS } from './setting-synonyms';
import { tokenMatchesHaystack } from './token-matches-haystack';

/**
 * Rank for search surfaces: exact label > label prefix > curated
 * synonym hit > incidental label word > anywhere else, so "dark"
 * ranks Theme above a label that merely mentions dark. 0 = no match.
 */
export function scoreSettingMatch(
  field: SearchableSettingField,
  section: SearchableSettingSection | undefined,
  query: string,
): number {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return 1;
  const haystack = settingSearchHaystack(field, section);
  if (!tokens.every((token) => tokenMatchesHaystack(token, haystack))) return 0;
  // A match that needed typo tolerance ranks below every exact match.
  if (!tokens.every((token) => haystack.includes(token))) return 10;
  const label = normalizeSettingSearchText(field.label);
  const phrase = tokens.join(' ');
  if (label === phrase) return 100;
  if (label.startsWith(phrase)) return 85;
  const synonyms = normalizeSettingSearchText(SETTING_SYNONYMS[field.key] ?? '');
  if (synonyms && tokens.every((token) => synonyms.includes(token))) {
    return tokens.every((token) => label.includes(token)) ? 75 : 70;
  }
  if (tokens.every((token) => label.includes(token))) return 60;
  return 20;
}
