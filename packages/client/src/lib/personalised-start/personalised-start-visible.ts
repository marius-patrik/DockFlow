/**
 * Whether the personalised-start line shows (UX §1, TODO row 35).
 * The Preferences setting is authoritative so Hide is reversible;
 * the legacy localStorage flag only counts until it migrates into
 * the setting, after which re-enabling in Preferences wins.
 */
export function personalisedStartVisible(settingValue: unknown, legacyHidden: boolean): boolean {
  if (settingValue === false) return false;
  if (settingValue === true) return true;
  return !legacyHidden;
}
