/**
 * First ```suggestion fenced block in a review-comment body.
 * Returns the replacement text ('' deletes the commented lines),
 * or null when the comment carries no suggestion.
 */
export function parseSuggestion(body: string): string | null {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const open = /^(`{3,})suggestion\s*$/.exec(lines[index]?.trim() ?? '');
    if (!open) continue;
    const fence = open[1] ?? '```';
    const collected: string[] = [];
    for (let next = index + 1; next < lines.length; next += 1) {
      const line = lines[next] ?? '';
      if (line.trim() === fence) return collected.join('\n');
      collected.push(line);
    }
    return null; // unterminated fence is not a suggestion GitHub would apply
  }
  return null;
}
