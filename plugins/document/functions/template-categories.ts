import type { DocumentTemplate } from './backstage';

export function templateCategories(list: DocumentTemplate[]): string[] {
  return [...new Set(list.map((item) => item.category))].sort();
}
