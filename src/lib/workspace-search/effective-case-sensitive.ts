/**
 * Effective case sensitivity for a query: the explicit toggle always
 * wins; with `search.smartCase` on, any uppercase letter (Unicode-aware,
 * so Slovak/Czech capitals count) in the query also forces
 * case-sensitive matching — VS Code smart-case semantics.
 */
export function effectiveCaseSensitive(
  query: string,
  caseSensitive: boolean,
  smartCase: boolean,
): boolean {
  if (caseSensitive) return true;
  if (!smartCase) return false;
  return /\p{Lu}/u.test(query);
}
