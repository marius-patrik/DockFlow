import type { ProjectSettings, SettingsResult } from './project-settings';

export function addFieldTemplate(settings: ProjectSettings, name: string): SettingsResult {
  const clean = name.trim();
  if (
    !clean ||
    settings.fieldTemplates.some((template) => template.name.toLowerCase() === clean.toLowerCase())
  ) {
    return {
      settings,
      message: `Field template "${name}" is empty or already exists`,
      changed: false,
    };
  }
  return {
    settings: {
      ...settings,
      fieldTemplates: [...settings.fieldTemplates, { name: clean, visible: true, builtin: false }],
    },
    message: `Added field template ${clean}`,
    changed: true,
  };
}
