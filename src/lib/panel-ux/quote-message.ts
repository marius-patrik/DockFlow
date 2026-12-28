/**
 * Quote a message into the composer draft (UX §20 Agent, TODO row 63):
 * every line becomes a markdown blockquote line, appended after any
 * existing draft so quoting never destroys work in progress. The result
 * ends with a blank line ready for the reply text.
 */
export function quoteMessage(draft: string, text: string): string {
  if (!text.trim()) return draft;
  const quoted = text
    .trim()
    .split('\n')
    .map((line) => (line.trim() ? `> ${line}` : '>'))
    .join('\n');
  const existing = draft.replace(/\s+$/, '');
  return existing ? `${existing}\n\n${quoted}\n\n` : `${quoted}\n\n`;
}
