/**
 * Voice-guide lint wordlist (UX §4): the mechanical half of the guide
 * in `.agents/notes/UX-IMPROVEMENTS.md`. Flags copy that blames the
 * user, hides behind jargon, or offers Yes/No as outcomes, and
 * suggests the plain replacement. Judgement (tone, nouns, sentence
 * case in context) stays with the writer; this catches the words.
 */
export interface VoiceIssue {
  term: string;
  suggestion: string;
}

const WORDLIST: readonly (readonly [RegExp, string])[] = [
  [/\byou failed\b/i, 'state what happened and the next step'],
  [/\binvalid input\b/i, 'name the field and the expected format'],
  [/\boops\b/i, 'state what happened plainly'],
  [/\bsomething went wrong\b/i, 'name what failed and what to do next'],
  [/\bplease note\b/i, 'state the fact directly'],
  [/\bnull\b|\bundefined\b|\bNaN\b/, 'describe the missing value in user terms'],
  [/\bstack trace\b/i, 'put technical detail behind the details disclosure'],
  [/^(yes|no)$/i, 'label the button with its outcome'],
];

export function checkVoice(copy: string): VoiceIssue[] {
  const found: (VoiceIssue & { index: number })[] = [];
  for (const [pattern, suggestion] of WORDLIST) {
    const match = copy.match(pattern);
    if (match) found.push({ term: match[0], suggestion, index: match.index ?? 0 });
  }
  return found
    .sort((a, b) => a.index - b.index)
    .map(({ term, suggestion }) => ({ term, suggestion }));
}
