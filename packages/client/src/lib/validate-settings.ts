import type { SettingsValues } from '@/lib/settings';
import { buildSettingsSchema } from './build-settings-schema';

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
