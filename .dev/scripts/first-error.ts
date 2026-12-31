/** First meaningful error line; warn noise never buries the cause. */
export function firstError(output: string): string {
  const lines = output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !/^(warn|warning|info|note)\b/i.test(line));
  return (
    lines.find((line) => /\b(error|fail|failed|conflict|✖|×)\b/i.test(line)) ??
    lines[0] ??
    'unknown failure'
  ).slice(0, 500);
}
