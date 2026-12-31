import { hasTabWord } from '@dockflow/lib/layout-edit-forms-has-tab-word';
import type { SettingField } from '@dockflow/lib/settings';

/** Every settings field that shapes the tab bar / tabs. */
export function isTabSettingField(field: SettingField): boolean {
  return hasTabWord(field.key) && !field.key.startsWith('database.');
}
