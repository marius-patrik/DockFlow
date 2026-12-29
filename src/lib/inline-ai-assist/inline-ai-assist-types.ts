/** Inline AI assist actions offered on long text fields (UX §18). */
export type InlineAiAssistAction = 'improve' | 'shorten' | 'expand';

/** One run of a word-level diff between the original and the suggestion. */
export interface WordDiffSegment {
  kind: 'same' | 'added' | 'removed';
  text: string;
}
