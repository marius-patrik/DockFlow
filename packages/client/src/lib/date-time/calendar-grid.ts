import { formatIsoDate } from './format-iso-date';

export interface CalendarDay {
  iso: string;
  dayOfMonth: number;
  inMonth: boolean;
}

/** The 42 cells (6 weeks) covering a month view. `firstDay` follows
 * Intl week info: 1 = Monday … 7 = Sunday. */
export function calendarGrid(year: number, month: number, firstDay: number): CalendarDay[] {
  const first = new Date(year, month, 1, 12);
  // JS getDay(): 0 = Sunday … 6 = Saturday; convert to 1..7 Mon..Sun.
  const firstWeekday = ((first.getDay() + 6) % 7) + 1;
  const lead = (firstWeekday - firstDay + 7) % 7;
  const start = new Date(year, month, 1 - lead, 12);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12);
    return {
      iso: formatIsoDate(date),
      dayOfMonth: date.getDate(),
      inMonth: date.getMonth() === month,
    };
  });
}
