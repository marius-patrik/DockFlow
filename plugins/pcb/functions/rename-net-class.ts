import type { ProjectSettings, SettingsResult } from './project-settings';

export function renameNetClass(
  settings: ProjectSettings,
  from: string,
  to: string,
): SettingsResult {
  const name = to.trim();
  if (!name || settings.netClasses.some((cls) => cls.name.toLowerCase() === name.toLowerCase())) {
    return { settings, message: `Net class name "${to}" is empty or already used`, changed: false };
  }
  if (from === 'Default') {
    return { settings, message: 'The Default net class cannot be renamed', changed: false };
  }
  let changed = false;
  const netClasses = settings.netClasses.map((cls) => {
    if (cls.name !== from) return cls;
    changed = true;
    return { ...cls, name };
  });
  return {
    settings: changed ? { ...settings, netClasses } : settings,
    message: changed ? `Renamed net class ${from} to ${name}` : `No net class named ${from}`,
    changed,
  };
}
