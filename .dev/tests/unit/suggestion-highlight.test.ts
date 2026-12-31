import { describe, expect, test } from 'bun:test';
import { firstSuggestionHighlight } from '../../../packages/client/src/lib/omnibar/first-suggestion-highlight';
import { moveSuggestionHighlight } from '../../../packages/client/src/lib/omnibar/move-suggestion-highlight';

/** Verdict group C: search highlight — one row highlighted whenever
 *  results show, disabled rows never highlighted. */
describe('omnibar suggestion highlight', () => {
  test('first enabled suggestion is highlighted on open', () => {
    expect(firstSuggestionHighlight([{}, {}, {}])).toBe(0);
    expect(firstSuggestionHighlight([{ disabled: true }, {}, {}])).toBe(1);
    expect(firstSuggestionHighlight([{ disabled: true }])).toBe(-1);
    expect(firstSuggestionHighlight([])).toBe(-1);
  });

  test('keyboard movement wraps and skips disabled rows', () => {
    const rows = [{}, { disabled: true }, {}];
    expect(moveSuggestionHighlight(rows, 0, 1)).toBe(2);
    expect(moveSuggestionHighlight(rows, 2, 1)).toBe(0);
    expect(moveSuggestionHighlight(rows, 0, -1)).toBe(2);
    expect(moveSuggestionHighlight(rows, 2, -1)).toBe(0);
    expect(moveSuggestionHighlight([{ disabled: true }], -1, 1)).toBe(-1);
    expect(moveSuggestionHighlight([], -1, 1)).toBe(-1);
  });
});
