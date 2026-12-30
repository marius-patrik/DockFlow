/**
 * Localised file size (UX phase 19, §19): Intl unit formatting, so
 * the decimal separator, grouping and unit label follow the
 * locale ("1.5 MB" en, "1,5 MB" cs/sk) instead of hard-coded
 * English. SI steps (1000) match the Intl unit labels.
 * Negative or non-finite input clamps to 0 B.
 */
const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte', 'petabyte'] as const;

export function formatFileSize(bytes: number, locale: string): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  let value = safe;
  let index = 0;
  while (value >= 1000 && index < UNITS.length - 1) {
    value /= 1000;
    index += 1;
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: UNITS[index],
    unitDisplay: 'short',
    maximumFractionDigits: index === 0 ? 0 : 1,
  }).format(value);
}
