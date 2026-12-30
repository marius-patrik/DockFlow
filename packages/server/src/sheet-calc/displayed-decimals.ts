/** Decimals a number-format pattern displays; null = leave value alone. */
export function displayedDecimals(pattern: string | undefined): number | null {
  if (!pattern || /^general$/i.test(pattern.trim())) return null;
  const section = pattern
    .split(';')[0]!
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '');
  if (/E[+-]0/i.test(section) || section.includes('/')) return null;
  if (/[ymdhHs]/.test(section) && !/[0#]/.test(section)) return null;
  const dot = section.indexOf('.');
  if (dot === -1) return /[0#]/.test(section) ? 0 : null;
  const decimals = /^[0#?]+/.exec(section.slice(dot + 1))?.[0].length ?? 0;
  return section.includes('%') ? decimals + 2 : decimals;
}
