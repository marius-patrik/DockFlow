/**
 * React keys for list items whose identity can legitimately repeat
 * (coincident sketch entities, repeated draft points): the item's
 * identity plus its occurrence number among identical items, so
 * duplicates stay distinct and keys are stable for a given list.
 */
export function occurrenceKeys<T>(items: readonly T[], identity: (item: T) => string): string[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const id = identity(item);
    const occurrence = seen.get(id) ?? 0;
    seen.set(id, occurrence + 1);
    return `${id}#${occurrence}`;
  });
}
