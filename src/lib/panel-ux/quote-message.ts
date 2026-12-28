/**
 * Quote a message into the composer draft (UX §20 Agent, TODO row 63):
 * every line becomes a markdown blockquote line, appended after any
 * existing draft so quoting never destroys work in progress. The result
 * ends with a blank line ready for the reply text. Long messages are
 * capped (ported from duplicate PR #744) so quoting never floods it.
 */
export function quoteMessage(draft: string, text: string, maxChars = 2000): string {
  const trimmed = text.trim();
  if (!trimmed) return draft;
  const capped = trimmed.length > maxChars ? `${trimmed.slice(0, maxChars).trimEnd()}\n…` : trimmed;
  const quoted = capped
    .split('\n')
    .map((line) => (line.trim() ? `> ${line}` : '>'))
    .join('\n');
  const existing = draft.replace(/\s+$/, '');
  return existing ? `${existing}\n\n${quoted}\n\n` : `${quoted}\n\n`;
}
