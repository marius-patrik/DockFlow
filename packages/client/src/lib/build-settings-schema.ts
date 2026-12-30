import { z } from 'zod';
import { isCssColor } from '@/lib/color/is-css-color';
import type { SettingField, SettingsValues } from '@/lib/settings';
import { ALL_FIELDS } from '@/lib/settings-schema';
import { isCalendarDate } from './is-calendar-date';

let cachedSettingsSchema: z.ZodType<SettingsValues> | null = null;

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
    case 'wallpaper':
      // Upload reference / URL / gradient / small data URL. The cap
      // keeps one field from blowing the 256 KB settings record;
      // uploads live in the blob store, not here.
      return z.string().max(200_000, 'Wallpaper value is too large; upload the image instead');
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

/** Zod schema for the whole values record, built from settings.yaml (cached:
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
