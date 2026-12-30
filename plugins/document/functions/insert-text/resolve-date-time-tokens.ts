import { formatDateTime } from './format-date-time';

export function resolveDateTimeTokens(value: string, date: Date, locale = 'en-GB'): string {
  return value.replace(/\{datetime:([a-z-]+)\}/g, (_match, formatId: string) =>
    formatDateTime(date, formatId, locale),
  );
}
