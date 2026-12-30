import type { DocumentTextObject } from './text-object-types';

export function breakTextBoxLink(objects: DocumentTextObject[], id: string): DocumentTextObject[] {
  const target = objects.find((item) => item.id === id);
  if (!target) return objects;
  return objects.map((item) => {
    if (item.id === id) return { ...item, nextId: null, previousId: null };
    if (item.id === target.nextId) return { ...item, previousId: null };
    if (item.id === target.previousId) return { ...item, nextId: null };
    return item;
  });
}
