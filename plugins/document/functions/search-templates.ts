import type { DocumentTemplate } from './backstage';

export function searchTemplates(
  list: DocumentTemplate[],
  query: string,
  category?: string,
): DocumentTemplate[] {
  const needle = query.trim().toLowerCase();
  return list.filter(
    (item) =>
      (!category || item.category === category) &&
      (!needle ||
        item.title.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle)),
  );
}
