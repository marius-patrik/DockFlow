import type { TemplateDef } from './lifecycle-templates';

export function templateCategories(templates: TemplateDef[]): string[] {
  return [...new Set(templates.map((t) => t.category))];
}
