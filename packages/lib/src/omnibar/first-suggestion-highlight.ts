/**
 * Omnibar suggestion highlight (verdict group C): exactly one row is
 * highlighted whenever the dropdown shows results — the first enabled
 * suggestion on open — and disabled rows never take the highlight.
 * -1 only when there is nothing selectable.
 */
export interface HighlightableSuggestion {
  disabled?: boolean | undefined;
}

export function firstSuggestionHighlight(suggestions: readonly HighlightableSuggestion[]): number {
  return suggestions.findIndex((suggestion) => !suggestion.disabled);
}
