import type { DocumentTextObject } from './text-object-types';

export function linkTextBoxes(
  objects: DocumentTextObject[],
  fromId: string,
  toId: string,
): DocumentTextObject[] {
  if (fromId === toId) return objects;
  const from = objects.find((item) => item.id === fromId);
  const to = objects.find((item) => item.id === toId);
  if (!from || !to || from.nextId || to.previousId) return objects;
  // Refuse cycles: walking forward from `to` must not reach `from`.
  let cursor: DocumentTextObject | undefined = to;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.id === fromId) return objects;
    seen.add(cursor.id);
    cursor = objects.find((item) => item.id === cursor?.nextId);
  }
  return objects.map((item) =>
    item.id === fromId
      ? { ...item, nextId: toId }
      : item.id === toId
        ? { ...item, previousId: fromId }
        : item,
  );
}
