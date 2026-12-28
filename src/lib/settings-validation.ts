/**
 * Settings form validation (zod schema built from settings.json).
 * Split from settings.ts: only the Settings panel validates, so zod
 * stays out of the shell chunk (perf budget).
 */
import { z } from 'zod';
import { isCssColor } from '@/lib/color/is-css-color';
import type { SettingField, SettingsValues } from '@/lib/settings';
import { ALL_FIELDS } from '@/lib/settings-schema';

/** True only for a real calendar date in `YYYY-MM-DD` form:
 *  `2026-02-31` matches the shape but must not persist (downstream
 *  `Date` parsing turns it into a different day or `NaN`). */
export function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function fieldSchema(field: SettingField): z.ZodType {
  switch (field.type) {
    case 'boolean':
      return z.boolean();
    case 'number':
    case 'slider': {
      // Finite only: Infinity/NaN survive in memory but serialise to
      // `null` in JSON (localStorage + Postgres), silently corrupting
      // the stored value on the next save.
      let schema = z.number().finite('Use a finite number');
      if (field.min !== undefined) schema = schema.min(field.min);
      if (field.max !== undefined) schema = schema.max(field.max);
      return schema;
    }
    case 'select': {
      const values = (field.options ?? []).map((option) => option.value);
      return values.length > 0 ? z.enum(values as [string, ...string[]]) : z.string();
    }
    case 'multiselect':
      // Deliberately not restricted to `options`: multiselect values
      // can be legitimately custom (e.g. editor ruler columns), and
      // rejecting them would force data loss on save.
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
        ? z.string().refine(isCalendarDate, 'Use a valid date')
        : z.union([z.literal(''), z.string().refine(isCalendarDate, 'Use a valid date')]);
    default:
      return field.required
        ? z.string().refine((value) => value.trim().length > 0, 'Required')
        : z.string();
  }
}

let cachedSettingsSchema: z.ZodType<SettingsValues> | null = null;

/** Zod schema for the whole values record, built from settings.json (cached:
 *  validateSettings runs per keystroke in the Settings form).
 *  Unknown keys are deliberately not flagged: a record written by a
 *  newer build must round-trip through this one without its extra
 *  settings being treated as errors (never lose data). */
export function buildSettingsSchema(): z.ZodType<SettingsValues> {
  cachedSettingsSchema ??= z.object(
    Object.fromEntries(ALL_FIELDS.map((field) => [field.key, fieldSchema(field)])),
  ) as z.ZodType<SettingsValues>;
  return cachedSettingsSchema;
}

/** Returns {fieldKey: message} for invalid values, empty when valid.
 *  A non-record root (null/array from corrupt storage) reports under
 *  the empty key instead of looking valid. */
export function validateSettings(values: SettingsValues): Record<string, string> {
  const result = buildSettingsSchema().safeParse(values);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '');
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}
 * Settings form validation (zod schema built from settings.yaml).
      let schema = z.number();
        ? z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')
        : z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')]);
    default: {
      let schema = z.string();
      if (field.required) schema = schema.min(1, 'Required');
/** Zod schema for the whole values record, built from settings.yaml (cached:
 *  validateSettings runs per keystroke in the Settings form). */
/** Returns {fieldKey: message} for invalid values, empty when valid. */
    if (key && !errors[key]) errors[key] = issue.message;
