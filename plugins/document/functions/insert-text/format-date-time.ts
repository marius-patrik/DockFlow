import { DATE_TIME_FORMATS } from './building-block-types';

export function formatDateTime(date: Date, formatId: string, locale = 'en-GB'): string {
  const format = DATE_TIME_FORMATS.find((item) => item.id === formatId) ?? DATE_TIME_FORMATS[0];
  if (format.id === 'date-iso') return date.toISOString().slice(0, 10);
  try {
    return new Intl.DateTimeFormat(locale, format.options as Intl.DateTimeFormatOptions).format(
      date,
    );
  } catch {
    return new Intl.DateTimeFormat('en-GB', format.options as Intl.DateTimeFormatOptions).format(
      date,
    );
  }
}
