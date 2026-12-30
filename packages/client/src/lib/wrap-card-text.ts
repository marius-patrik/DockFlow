/** Wrap text to at most `maxLines` lines of roughly `perLine` chars. */
export function wrapCardText(value: string, perLine: number, maxLines: number): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && line.length + 1 + word.length > perLine) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < value.trim().length) {
      lines[maxLines - 1] = `${(lines[maxLines - 1] ?? '').replace(/…$/, '')}…`;
    }
  }
  return lines.length > 0 ? lines : [''];
}
