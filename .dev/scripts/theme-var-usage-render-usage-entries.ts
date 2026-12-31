/**
 * Render entries as a Biome-formatted object literal (single quotes,
 * unquoted keys, trailing commas) so generated files pass
 * `biome format` exactly as written — JSON.stringify output does not.
 */
export function renderUsageEntries(entries: [string, { area: string; count: number }[]][]): string {
  if (entries.length === 0) return '{}';
  const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const lines = entries.flatMap(([name, areas]) => [
    `  ${quote(name)}: [`,
    ...areas.flatMap(({ area, count }) => [
      '    {',
      `      area: ${quote(area)},`,
      `      count: ${count},`,
      '    },',
    ]),
    '  ],',
  ]);
  return `{\n${lines.join('\n')}\n}`;
}
