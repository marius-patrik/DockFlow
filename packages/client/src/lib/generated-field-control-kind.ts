import type { SettingField } from '@/lib/settings';
import type { GeneratedFieldControlKind } from './layout-edit-forms';

export function generatedFieldControlKind(field: SettingField): GeneratedFieldControlKind {
  if (field.type === 'boolean') return 'boolean';
  if (field.type === 'select' && field.options) return 'select';
  if (field.type === 'multiselect' && field.options) return 'multiselect';
  if (field.type === 'color') return 'color';
  if (field.type === 'number' || field.type === 'slider') return 'number';
  if (field.type === 'textarea') return 'textarea';
  return 'text';
}
