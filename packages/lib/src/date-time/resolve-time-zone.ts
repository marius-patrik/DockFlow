/**
 * Resolve the account time-zone setting (`general.timeZone`) to a
 * zone Intl accepts. Blank, non-string or unknown values fall back
 * to this device's zone — a typo in Settings must never break date
 * rendering or silently pin another operator's zone (anyone row 102:
 * no timezone setting existed, host/browser zone was implicit).
 */
export function resolveTimeZone(setting: unknown, deviceZone?: string): string {
  const fallback = deviceZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (typeof setting !== 'string' || !setting.trim()) return fallback;
  const candidate = setting.trim();
  try {
    // Throws RangeError for unknown IANA names.
    new Intl.DateTimeFormat('en', { timeZone: candidate });
    return candidate;
  } catch {
    return fallback;
  }
}
