import { hasTabWord } from '@dockflow/lib/layout-edit-forms-has-tab-word';
import type { ThemeVariable } from '@dockflow/lib/theme';

/** Theme variables that shape the tab bar: Tabs group + tab geometry. */
export function isTabThemeVariable(variable: ThemeVariable): boolean {
  return variable.group === 'Tabs' || hasTabWord(variable.name);
}
