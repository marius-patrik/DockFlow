import { BUILTIN_TEMPLATES, type ProjectTemplate } from './project-templates';

export function templatesByCategory(): Array<{ category: string; templates: ProjectTemplate[] }> {
  const categories: string[] = [];
  for (const template of BUILTIN_TEMPLATES) {
    if (!categories.includes(template.category)) categories.push(template.category);
  }
  return categories.map((category) => ({
    category,
    templates: BUILTIN_TEMPLATES.filter((template) => template.category === category),
  }));
}
