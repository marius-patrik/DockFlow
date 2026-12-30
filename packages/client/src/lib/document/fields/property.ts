import type { FieldContext } from './field-types';

export function property(context: FieldContext, key: string): string {
  const value = context.properties?.[key] ?? context.customProperties?.[key];
  return value === undefined ? '' : String(value);
}
