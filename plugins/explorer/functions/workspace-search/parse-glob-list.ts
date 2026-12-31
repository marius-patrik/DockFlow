/**
 * Parse a VS Code-style comma-separated glob list ("packages/client/src/**, *.md").
 * Braces keep their inner commas: "*.{ts,tsx}" stays one pattern.
 * Patterns are bounded and shell/glob metacharacters that would escape
 * the workspace ("..", absolute paths) are dropped.
 */
export function parseGlobList(input: string | undefined): string[] {
  if (!input) return [];
  const patterns: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of input) {
    if (char === '{') depth += 1;
    if (char === '}') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      patterns.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  patterns.push(current);
  return patterns
    .map((pattern) => pattern.trim())
    .filter(
      (pattern) =>
        pattern.length > 0 &&
        pattern.length <= 200 &&
        !pattern.startsWith('/') &&
        !pattern.split('/').includes('..'),
    )
    .slice(0, 20);
}
