/** Expand {title} {date} {time} {seq}; result is a safe file stem. */
export function expandFilenamePattern(
  pattern: string,
  tokens: { title: string; positionSec?: number; sequence?: number; now?: Date },
): string {
  const now = tokens.now ?? new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const expanded = (pattern || '{title}')
    .replaceAll('{title}', tokens.title || 'video')
    .replaceAll('{date}', `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`)
    .replaceAll('{time}', String(Math.round(tokens.positionSec ?? 0)))
    .replaceAll('{seq}', String(tokens.sequence ?? 1).padStart(3, '0'));
  const safe = expanded
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  return (safe || 'video').slice(0, 180);
}
