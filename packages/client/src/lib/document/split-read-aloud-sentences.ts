/** Sentence segmentation for read-aloud with highlight spans. */
export function splitReadAloudSentences(
  text: string,
): Array<{ text: string; start: number; end: number }> {
  const out: Array<{ text: string; start: number; end: number }> = [];
  for (const match of text.matchAll(/[^.!?…]+[.!?…]+["”'’)]*\s*|\S[^.!?…]*$/g)) {
    const sentence = match[0];
    if (!sentence.trim()) continue;
    const start = match.index ?? 0;
    out.push({ text: sentence.trim(), start, end: start + sentence.length });
  }
  return out;
}
