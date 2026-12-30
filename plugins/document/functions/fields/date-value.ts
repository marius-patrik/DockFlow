import type { FieldContext } from './field-types';
import { property } from './property';

export function dateValue(context: FieldContext, key?: string): Date {
  const raw = key ? property(context, key) : context.now;
  const date = raw ? new Date(raw) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
