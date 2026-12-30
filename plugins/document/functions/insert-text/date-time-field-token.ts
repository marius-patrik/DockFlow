import { DATE_TIME_FORMATS } from './building-block-types';

/** Field token inserted for update-automatically date/time. */
export function dateTimeFieldToken(formatId: string): string {
  return `{datetime:${DATE_TIME_FORMATS.some((item) => item.id === formatId) ? formatId : 'date-long'}}`;
}
