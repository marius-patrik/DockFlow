import type { DocumentTextObject } from './text-object-types';

export function textBoxChain(objects: DocumentTextObject[], id: string): DocumentTextObject[] {
  const byId = new Map(objects.map((item) => [item.id, item]));
  let head = byId.get(id);
  if (!head) return [];
  const seenBack = new Set<string>();
  while (head.previousId && byId.has(head.previousId) && !seenBack.has(head.id)) {
    seenBack.add(head.id);
    head = byId.get(head.previousId) as DocumentTextObject;
  }
  const chain: DocumentTextObject[] = [];
  const seen = new Set<string>();
  let cursor: DocumentTextObject | undefined = head;
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.push(cursor);
    cursor = cursor.nextId ? byId.get(cursor.nextId) : undefined;
  }
  return chain;
}
