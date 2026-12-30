import type { ThemeVariable } from '@/lib/theme';
import { hasTabWord } from './layout-edit-forms-has-tab-word';

/** Theme variables that shape the tab bar: Tabs group + tab geometry. */
export function isTabThemeVariable(variable: ThemeVariable): boolean {
  return variable.group === 'Tabs' || hasTabWord(variable.name);
}
