/**
 * Convert leading indentation between tabs and spaces (the indentation
 * picker's Convert actions). Only the leading whitespace run of each
 * line changes; line endings and interior whitespace are preserved.
 * Spaces-to-tabs groups full tab-size runs, keeping any remainder.
 */
export function convertIndentation(
  content: string,
  to: 'spaces' | 'tabs',
  tabSize: number,
): string {
  const size = Math.min(8, Math.max(1, Math.round(tabSize) || 2));
  return content
    .split('\n')
    .map((line) => {
      const match = /^[ \t]+/.exec(line);
      if (!match) return line;
      const indent = match[0];
      const rest = line.slice(indent.length);
      if (to === 'spaces') {
        return indent.replace(/\t/g, ' '.repeat(size)) + rest;
      }
      const width = indent.replace(/\t/g, ' '.repeat(size)).length;
      return '\t'.repeat(Math.floor(width / size)) + ' '.repeat(width % size) + rest;
    })
    .join('\n');
}
