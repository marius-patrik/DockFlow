import type { NetClass } from './board-setup';
import type { ProjectSettings, SettingsResult } from './project-settings';

export function upsertNetClass(settings: ProjectSettings, cls: NetClass): SettingsResult {
  const name = cls.name.trim();
  if (!name) return { settings, message: 'Net class name is empty', changed: false };
  const existing = settings.netClasses.findIndex(
    (entry) => entry.name.toLowerCase() === name.toLowerCase(),
  );
  const clean = { ...cls, name };
  const netClasses =
    existing >= 0
      ? settings.netClasses.map((entry, index) => (index === existing ? clean : entry))
      : [...settings.netClasses, clean];
  return {
    settings: { ...settings, netClasses },
    message: existing >= 0 ? `Updated net class ${name}` : `Added net class ${name}`,
    changed: true,
  };
}
