import type { SettingsNavGrouping } from './settings-intent-group';

export function resolveSettingsNavGrouping(value: unknown): SettingsNavGrouping {
  return value === 'flat' || value === 'alphabetical' ? value : 'intent';
}
