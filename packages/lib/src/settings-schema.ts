/**
 * Full settings schema (sections/fields/labels/options) from
 * settings.yaml. Imported only by lazy surfaces (Settings panel,
 * command palette, shell edit panel, validation) so schema metadata
 * stays out of the shell chunk; defaults live in settings-defaults.ts.
 */

import schemaYaml from '../../../settings.yaml';
import { parseYaml } from './parse-yaml';
import type { SettingField, SettingSection } from './settings';

const schemaJson: unknown = parseYaml(schemaYaml);

export const SETTINGS_SCHEMA: { sections: SettingSection[] } = schemaJson as {
  sections: SettingSection[];
};

export const ALL_FIELDS: SettingField[] = SETTINGS_SCHEMA.sections.flatMap(
  (section) => section.fields,
);
