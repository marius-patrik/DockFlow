import { matchesSearch } from '@dockflow/lib/matches-search';
import type { SettingSection } from '@dockflow/lib/settings';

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
