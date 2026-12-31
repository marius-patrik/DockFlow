/**
 * Full settings schema (sections/fields/labels/options) from
 * settings.yaml. Imported only by lazy surfaces (Settings panel,
 * command palette, shell edit panel, validation) so schema metadata
 * stays out of the shell chunk; defaults live in settings-defaults.ts.
 *
 * Options that enumerate a canonical registry are derived here, not
 * hand-listed in settings.yaml (#1730): `general.startPanel` offers
 * exactly the panel catalogue, so a new panel is startable in the
 * same change that registers it and stale ids (chat/editor) cannot
 * linger.
 */

import schemaYaml from '../../../settings.yaml';
import { PANEL_CATALOGUE } from './panel-ids';
import { parseYaml } from './parse-yaml';
import type { SettingField, SettingSection } from './settings';

const schemaJson: unknown = parseYaml(schemaYaml);

// Clone before deriving options: parseYaml caches by source text, so
// mutating the parsed object would leak into direct yaml readers.
export const SETTINGS_SCHEMA: { sections: SettingSection[] } = structuredClone(schemaJson) as {
  sections: SettingSection[];
};

for (const section of SETTINGS_SCHEMA.sections) {
  for (const field of section.fields) {
    if (field.key === 'general.startPanel') {
      field.options = [
        { value: 'none', label: 'None (empty workspace)' },
        ...PANEL_CATALOGUE.map((panel) => ({ value: panel.id, label: panel.title })),
      ];
    }
  }
}

export const ALL_FIELDS: SettingField[] = SETTINGS_SCHEMA.sections.flatMap(
  (section) => section.fields,
);
