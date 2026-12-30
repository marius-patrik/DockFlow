import type { ProjectSettings, SettingsResult } from './project-settings';

export function removeNetClass(settings: ProjectSettings, name: string): SettingsResult {
  if (name === 'Default') {
    return { settings, message: 'The Default net class cannot be removed', changed: false };
  }
  const netClasses = settings.netClasses.filter((cls) => cls.name !== name);
  if (netClasses.length === settings.netClasses.length) {
    return { settings, message: `No net class named ${name}`, changed: false };
  }
  return {
    settings: { ...settings, netClasses },
    message: `Removed net class ${name}`,
    changed: true,
  };
}
