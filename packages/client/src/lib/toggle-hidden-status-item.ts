/** Toggle one id; returns a new list (input never mutated). */
export function toggleHiddenStatusItem(hidden: readonly string[], id: string): string[] {
  return hidden.includes(id) ? hidden.filter((entry) => entry !== id) : [...hidden, id];
}
