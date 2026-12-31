import type { GeneratedFieldControlKind } from '@dockflow/lib/layout-edit-forms';
import type { SettingField } from '@dockflow/lib/settings';

export function generatedFieldControlKind(field: SettingField): GeneratedFieldControlKind {
  if (field.type === 'boolean') return 'boolean';
  if (field.type === 'select' && field.options) return 'select';
  if (field.type === 'multiselect' && field.options) return 'multiselect';
  if (field.type === 'color') return 'color';
  if (field.type === 'number' || field.type === 'slider') return 'number';
  if (field.type === 'textarea') return 'textarea';
  return 'text';
}
