/**
 * Replace lines startLine..endLine (1-based, inclusive) with the
 * suggestion text. Preserves the file's line-ending style and whether
 * it ends with a final newline. Throws on an out-of-range span so a
 * stale comment can never silently rewrite the wrong lines.
 */
export function applySuggestionToContent(
  content: string,
  startLine: number,
  endLine: number,
  suggestion: string,
): string {
  const crlf = content.includes('\r\n');
  const normalized = content.replace(/\r\n/g, '\n');
  const finalNewline = normalized.endsWith('\n');
  const lines = (finalNewline ? normalized.slice(0, -1) : normalized).split('\n');
  if (
    !Number.isInteger(startLine) ||
    !Number.isInteger(endLine) ||
    startLine < 1 ||
    endLine < startLine ||
    endLine > lines.length
  ) {
    throw new Error(
      `Suggestion lines ${startLine}-${endLine} are outside the file (${lines.length} lines)`,
    );
  }
  const replacement = suggestion === '' ? [] : suggestion.replace(/\r\n/g, '\n').split('\n');
  lines.splice(startLine - 1, endLine - startLine + 1, ...replacement);
  const joined = lines.join('\n') + (finalNewline && lines.length > 0 ? '\n' : '');
  return crlf ? joined.replace(/\n/g, '\r\n') : joined;
}
