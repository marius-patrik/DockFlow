import type { BlameLine } from './parse-blame-porcelain';

/**
 * End-of-line annotation text for the current-line blame decoration.
 * Age is `Intl.RelativeTimeFormat` in the app language; the
 * uncommitted label comes from i18n (`editorBlameUncommitted`).
 */
export function formatBlameDecoration(
  blame: BlameLine | undefined,
  nowSeconds: number,
  locale = 'en',
  uncommittedLabel = 'Not committed yet',
): string | null {
  if (!blame) return null;
  if (/^0+$/.test(blame.hash)) return uncommittedLabel;
  const when = formatRelativeAge(blame.time, nowSeconds, locale);
  const summary = blame.summary.length > 60 ? `${blame.summary.slice(0, 57)}…` : blame.summary;
  return `${blame.author}, ${when} • ${summary}`;
}

function formatRelativeAge(time: number, nowSeconds: number, locale: string): string {
  const diff = time - nowSeconds;
  const abs = Math.abs(diff);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (abs < 60) return format.format(Math.round(diff), 'second');
  if (abs < 3600) return format.format(Math.round(diff / 60), 'minute');
  if (abs < 86_400) return format.format(Math.round(diff / 3600), 'hour');
  if (abs < 86_400 * 30) return format.format(Math.round(diff / 86_400), 'day');
  if (abs < 86_400 * 365) return format.format(Math.round(diff / (86_400 * 30)), 'month');
  return format.format(Math.round(diff / (86_400 * 365)), 'year');
}
