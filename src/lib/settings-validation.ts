/**
 * Settings form validation (zod schema built from settings.yaml).
 * Split from settings.ts: only the Settings panel validates, so zod
 * stays out of the shell chunk (perf budget).
 */
import { z } from 'zod';
import { isCssColor } from '@/lib/color/is-css-color';
import type { SettingField, SettingsValues } from '@/lib/settings';
import { ALL_FIELDS } from '@/lib/settings-schema';

function fieldSchema(field: SettingField): z.ZodType {
  switch (field.type) {
    case 'boolean':
      return z.boolean();
    case 'number':
    case 'slider': {
      let schema = z.number();
      if (field.min !== undefined) schema = schema.min(field.min);
      if (field.max !== undefined) schema = schema.max(field.max);
      return schema;
    }
    case 'select': {
      const values = (field.options ?? []).map((option) => option.value);
      return values.length > 0 ? z.enum(values as [string, ...string[]]) : z.string();
    }
    case 'multiselect':
      return z.array(z.string());
    case 'color':
      return z
        .string()
        .refine(
          isCssColor,
          'Use a CSS colour: hex, rgb(), hsl(), oklch(), lab(), color-mix() or a named colour',
        );
    case 'date':
      return field.required
        ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')
        : z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')]);
    default: {
      let schema = z.string();
      if (field.required) schema = schema.min(1, 'Required');
      return schema;
    }
  }
}

let cachedSettingsSchema: z.ZodType<SettingsValues> | null = null;

/** Zod schema for the whole values record, built from settings.yaml (cached:
 *  validateSettings runs per keystroke in the Settings form). */
export function buildSettingsSchema(): z.ZodType<SettingsValues> {
  cachedSettingsSchema ??= z.object(
    Object.fromEntries(ALL_FIELDS.map((field) => [field.key, fieldSchema(field)])),
  ) as z.ZodType<SettingsValues>;
  return cachedSettingsSchema;
}

/** Returns {fieldKey: message} for invalid values, empty when valid. */
export function validateSettings(values: SettingsValues): Record<string, string> {
  const result = buildSettingsSchema().safeParse(values);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '');
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}
