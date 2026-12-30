export function cueQuoted(line: string): string {
  const match = line.match(/"([^"]*)"/);
  if (match) return match[1] ?? '';
  return line.replace(/^\S+\s+/, '').trim();
}
