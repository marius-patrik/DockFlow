import { GeneratedSettingField } from '@dockflow/lib/components/generated-setting-field';
import { SearchBox } from '@dockflow/lib/components/shell-edit-generated-forms-search-box';
import { filterSettingSections } from '@dockflow/lib/filter-setting-sections';
import { SETTINGS_SCHEMA } from '@dockflow/lib/settings-schema';
import { useMemo, useState } from 'react';

/** Every field in settings.json, grouped by section, searchable. */
export function AllSettingsForm() {
  const [query, setQuery] = useState('');
  const sections = useMemo(() => filterSettingSections(SETTINGS_SCHEMA.sections, query), [query]);
  const total = SETTINGS_SCHEMA.sections.reduce((sum, s) => sum + s.fields.length, 0);
  return (
    <div className="grid gap-2">
      <SearchBox value={query} onChange={setQuery} placeholder={`Search all ${total} settings…`} />
      {sections.map((section, index) => (
        <details
          key={section.id}
          open={Boolean(query) || index === 0}
          className="rounded-lg border border-border"
        >
          <summary className="cursor-pointer px-2.5 py-2 text-xs font-medium">
            {section.title}
            <span className="ms-1.5 text-muted-foreground">{section.fields.length}</span>
          </summary>
          <div className="grid gap-3 border-t border-border px-2.5 py-2.5">
            {section.fields.map((field) => (
              <GeneratedSettingField key={field.key} field={field} />
            ))}
          </div>
        </details>
      ))}
      {sections.length === 0 ? (
        <p className="text-xs text-muted-foreground">No settings match “{query}”.</p>
      ) : null}
    </div>
  );
}
