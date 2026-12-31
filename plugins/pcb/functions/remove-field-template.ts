import type { ProjectSettings, SettingsResult } from './project-settings';

export function removeFieldTemplate(settings: ProjectSettings, name: string): SettingsResult {
  const target = settings.fieldTemplates.find((template) => template.name === name);
  if (!target) return { settings, message: `No field template named ${name}`, changed: false };
  if (target.builtin) {
    return { settings, message: `Built-in field ${name} cannot be removed`, changed: false };
  }
  return {
    settings: {
      ...settings,
      fieldTemplates: settings.fieldTemplates.filter((template) => template.name !== name),
    },
    message: `Removed field template ${name}`,
    changed: true,
  };
}
