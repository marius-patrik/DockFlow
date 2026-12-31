import { DAYS, MONTHS } from './field-types';

export function formatDatePicture(date: Date, picture: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const hour24 = date.getUTCHours();
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const tokens: Array<[string, string]> = [
    ['MMMM', MONTHS[date.getUTCMonth()] ?? ''],
    ['MMM', (MONTHS[date.getUTCMonth()] ?? '').slice(0, 3)],
    ['MM', pad(date.getUTCMonth() + 1)],
    ['M', String(date.getUTCMonth() + 1)],
    ['dddd', DAYS[date.getUTCDay()] ?? ''],
    ['ddd', (DAYS[date.getUTCDay()] ?? '').slice(0, 3)],
    ['dd', pad(date.getUTCDate())],
    ['d', String(date.getUTCDate())],
    ['yyyy', String(date.getUTCFullYear())],
    ['yy', pad(date.getUTCFullYear() % 100)],
    ['HH', pad(hour24)],
    ['H', String(hour24)],
    ['hh', pad(hour12)],
    ['h', String(hour12)],
    ['mm', pad(date.getUTCMinutes())],
    ['m', String(date.getUTCMinutes())],
    ['ss', pad(date.getUTCSeconds())],
    ['s', String(date.getUTCSeconds())],
    ['tt', hour24 < 12 ? 'AM' : 'PM'],
  ];
  let out = '';
  let i = 0;
  while (i < picture.length) {
    const quoted = picture.slice(i).match(/^'([^']*)'/);
    if (quoted) {
      out += quoted[1];
      i += quoted[0].length;
      continue;
    }
    const hit = tokens.find(([token]) => picture.startsWith(token, i));
    if (hit) {
      out += hit[1];
      i += hit[0].length;
    } else {
      out += picture[i];
      i += 1;
    }
  }
  return out;
}
