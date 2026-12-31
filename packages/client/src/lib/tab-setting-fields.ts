import type { SettingField, SettingSection } from '@/lib/settings';
import { isTabSettingField } from './is-tab-setting-field';

export function tabSettingFields(sections: SettingSection[]): SettingField[] {
  return sections.flatMap((section) => section.fields).filter(isTabSettingField);
}
