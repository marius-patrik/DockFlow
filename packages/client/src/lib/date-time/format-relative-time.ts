/**
 * Localised relative time (UX phase 19, §19): "3 hours ago",
 * "před 3 hodinami", "o 3 hodiny". Unit is chosen by magnitude;
 * `numeric: 'auto'` gives the locale's own words for now /
 * yesterday / tomorrow where it has them. Pure: locale and the
 * reference instant are parameters, so tests pin exact output.
 * Null or unparseable input returns '' (callers render nothing).
 */
const UNITS: Array<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: 'year', seconds: 365.25 * 24 * 60 * 60 },
  { unit: 'month', seconds: 30.44 * 24 * 60 * 60 },
  { unit: 'week', seconds: 7 * 24 * 60 * 60 },
  { unit: 'day', seconds: 24 * 60 * 60 },
  { unit: 'hour', seconds: 60 * 60 },
  { unit: 'minute', seconds: 60 },
  { unit: 'second', seconds: 1 },
];

export function formatRelativeTime(
  value: string | number | Date | null | undefined,
  locale: string,
  now: number = Date.now(),
): string {
  if (value === null || value === undefined || value === '') return '';
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (!Number.isFinite(time)) return '';
  const diffSeconds = (time - now) / 1000;
  const magnitude = Math.abs(diffSeconds);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (magnitude < 45) return formatter.format(0, 'second');
  for (const { unit, seconds } of UNITS) {
    if (magnitude >= seconds) {
      return formatter.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return formatter.format(0, 'second');
}
