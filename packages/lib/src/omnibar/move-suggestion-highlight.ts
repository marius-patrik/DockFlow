import type { HighlightableSuggestion } from './first-suggestion-highlight';

/** Move the omnibar highlight one enabled row, wrapping; -1 when
 *  nothing is selectable. Disabled rows are skipped, never landed on. */
export function moveSuggestionHighlight(
  suggestions: readonly HighlightableSuggestion[],
  current: number,
  delta: 1 | -1,
): number {
  if (suggestions.length === 0) return -1;
  let next = current;
  for (let step = 0; step < suggestions.length; step += 1) {
    next = (next + delta + suggestions.length) % suggestions.length;
    if (!suggestions[next]?.disabled) return next;
  }
  return -1;
}
