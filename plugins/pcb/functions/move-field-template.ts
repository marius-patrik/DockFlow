import {
  BUILTIN_FIELD_TEMPLATES,
  type FieldNameTemplate,
  type ProjectSettings,
  type SettingsResult,
} from './project-settings';

export function moveFieldTemplate(
  settings: ProjectSettings,
  name: string,
  direction: -1 | 1,
): SettingsResult {
  const index = settings.fieldTemplates.findIndex((template) => template.name === name);
  const target = index + direction;
  if (
    index < 0 ||
    target < BUILTIN_FIELD_TEMPLATES.length ||
    target >= settings.fieldTemplates.length
  ) {
    return { settings, message: `Field template ${name} cannot move that way`, changed: false };
  }
  const fieldTemplates = [...settings.fieldTemplates];
  const [moved] = fieldTemplates.splice(index, 1);
  fieldTemplates.splice(target, 0, moved as FieldNameTemplate);
  return { settings: { ...settings, fieldTemplates }, message: `Moved ${name}`, changed: true };
}
