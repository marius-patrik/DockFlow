import { normalizeSettingSearchText } from './normalize-setting-search-text';
import type { SearchableSettingField, SearchableSettingSection } from './setting-search-types';
import { SECTION_SYNONYMS, SETTING_SYNONYMS } from './setting-synonyms';
import { splitCamelCase } from './split-camel-case';

/** Everything a query token may match: label, key, copy, options, synonyms. */
export function settingSearchHaystack(
  field: SearchableSettingField,
  section?: SearchableSettingSection,
): string {
  const parts = [
    field.label,
    field.key,
    field.key.replace(/[._-]/g, ' '),
    // CamelCase key words, so "font size" finds editor.fontSize even
    // where no curated synonym entry exists yet.
    splitCamelCase(field.key),
    field.description ?? '',
    ...(field.options ?? []).flatMap((option) => [option.label, option.value]),
    SETTING_SYNONYMS[field.key] ?? '',
    // Section id as well as title: the id stays stable if the title is
    // localised, so "music …" / "video …" keep narrowing by section.
    section?.id ?? '',
    section?.title ?? '',
    section ? (SECTION_SYNONYMS[section.id] ?? '') : '',
  ];
  return normalizeSettingSearchText(parts.join(' '));
}
