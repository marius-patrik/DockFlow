/**
 * Localised absolute date-time with an explicit timezone (UX
 * phase 19, §19): the value behind every relative-time tooltip,
 * so "3 days ago" can always be checked against a real instant
 * in a named zone. Null or unparseable input returns ''.
 */
export function formatAbsoluteDateTime(
  value: string | number | Date | null | undefined,
  locale: string,
  timeZone?: string,
): string {
  if (value === null || value === undefined || value === '') return '';
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  // Explicit fields: dateStyle/timeStyle cannot combine with
  // timeZoneName, and the zone must always be shown.
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}
