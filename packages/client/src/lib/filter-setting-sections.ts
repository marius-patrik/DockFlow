import type { SettingSection } from '@/lib/settings';
import { matchesSearch } from './matches-search';

export function filterSettingSections(sections: SettingSection[], query: string): SettingSection[] {
  if (!query.trim()) return sections;
  return sections
    .map((section) => ({
      ...section,
      fields: section.fields.filter((field) =>
        matchesSearch(query, [field.label, field.key, field.description, section.title]),
      ),
    }))
    .filter((section) => section.fields.length > 0);
}
