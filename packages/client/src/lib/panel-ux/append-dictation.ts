/**
 * Append a final dictation transcript to the composer draft (UX §20,
 * TODO row 63): one separating space when the draft does not already
 * end in whitespace, transcript trimmed. Dictation fills the draft
 * for review — it never sends.
 */
export function appendDictation(draft: string, transcript: string): string {
  const spoken = transcript.trim();
  if (!spoken) return draft;
  if (!draft) return spoken;
  return /\s$/.test(draft) ? draft + spoken : `${draft} ${spoken}`;
}
