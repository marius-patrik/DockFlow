import { DATE_FORMATS } from '@dockflow/plugin-slide/functions/slide-comments-text';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function formatFieldDate(
  date: Date,
  formatId: string,
  language: string,
  calendar: SlideShape['fieldCalendar'],
): string {
  const format = DATE_FORMATS.find((f) => f.id === formatId) ?? DATE_FORMATS[0];
  try {
    return new Intl.DateTimeFormat(language || 'en', {
      ...format?.options,
      calendar,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', format?.options).format(date);
  }
}
