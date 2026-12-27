import { normalizeSearchText } from '../palette/normalize-search-text';
import type { SearchableSettingField, SearchableSettingSection } from './setting-search-types';
import { SECTION_SYNONYMS, SETTING_SYNONYMS } from './setting-synonyms';

/** Everything a query token may match: label, key, copy, options, synonyms. */
export function settingSearchHaystack(
  field: SearchableSettingField,
  section?: SearchableSettingSection,
): string {
  const parts = [
    field.label,
    field.key,
    field.key.replace(/[._-]/g, ' '),
    field.description ?? '',
    ...(field.options ?? []).flatMap((option) => [option.label, option.value]),
    SETTING_SYNONYMS[field.key] ?? '',
    section?.title ?? '',
    section ? (SECTION_SYNONYMS[section.id] ?? '') : '',
  ];
  return normalizeSearchText(parts.join(' '));
}
