import { isTabSettingField } from '@dockflow/lib/is-tab-setting-field';
import type { SettingField, SettingSection } from '@dockflow/lib/settings';

export function tabSettingFields(sections: SettingSection[]): SettingField[] {
  return sections.flatMap((section) => section.fields).filter(isTabSettingField);
}
