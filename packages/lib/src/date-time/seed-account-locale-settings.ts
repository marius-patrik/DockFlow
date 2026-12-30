import { resolvePreferredLanguage } from '../resolve-preferred-language';
import { normalizeRegion } from './normalize-region';

/**
 * First-run locale seeding (anyone programme): locale, region and
 * timezone are account settings seeded from the browser. Returns the
 * patch for whichever of `general.language`, `general.region` and
 * `general.timeZone` the account has not set yet — explicit choices
 * always win, and a fully configured account gets an empty patch.
 */
export function seedAccountLocaleSettings(
  values: Record<string, unknown>,
  browser: { languages?: readonly string[]; timeZone?: string },
): Record<string, string> {
  const patch: Record<string, string> = {};
  const languages = browser.languages ?? [];
  if (typeof values['general.language'] !== 'string' || !values['general.language']) {
    patch['general.language'] = resolvePreferredLanguage(languages);
  }
  if (!normalizeRegion(values['general.region'])) {
    for (const preference of languages) {
      const region = normalizeRegion(preference.trim().split(/[-_]/)[1]);
      if (region) {
        patch['general.region'] = region;
        break;
      }
    }
  }
  const timeZone = values['general.timeZone'];
  if ((typeof timeZone !== 'string' || !timeZone.trim()) && browser.timeZone) {
    patch['general.timeZone'] = browser.timeZone;
  }
  return patch;
}
