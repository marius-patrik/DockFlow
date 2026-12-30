import { DEFAULT_WEEKDAYS } from './insert-tables';

/** Monday-first month grid: weekday header + week rows of day numbers. */
export function calendarRows(
  year: number,
  month: number,
  weekdayLabels: string[] = DEFAULT_WEEKDAYS,
): string[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const cells: string[] = [
    ...Array(lead).fill(''),
    ...Array.from({ length: daysInMonth }, (_, i) => String(i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push('');
  const weeks: string[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const header = Array.from({ length: 7 }, (_, i) => weekdayLabels[i] ?? DEFAULT_WEEKDAYS[i] ?? '');
  return [header, ...weeks];
}
