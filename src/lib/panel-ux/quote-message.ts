/**
 * Append a message to the composer draft as a markdown blockquote, ready
 * for a reply underneath. Existing draft text is preserved above the quote;
 * long messages are capped so quoting never floods the composer.
 */
export function quoteMessage(draft: string, text: string, maxChars = 2000): string {
  const trimmed = text.trim();
  if (!trimmed) return draft;
  const capped = trimmed.length > maxChars ? `${trimmed.slice(0, maxChars).trimEnd()}\n…` : trimmed;
  const quoted = capped
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');
  const base = draft.trimEnd();
  return base ? `${base}\n\n${quoted}\n\n` : `${quoted}\n\n`;
}
