import { hasTabWord } from './layout-edit-forms-has-tab-word';

/** Every settings field that shapes the tab bar / tabs. */
export function isTabSettingField(field: { key: string }): boolean {
  return hasTabWord(field.key) && !field.key.startsWith('database.');
}
