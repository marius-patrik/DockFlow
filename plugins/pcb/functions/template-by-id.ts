import { BUILTIN_TEMPLATES, type ProjectTemplate } from './project-templates';

export function templateById(id: string): ProjectTemplate {
  const template = BUILTIN_TEMPLATES.find((entry) => entry.id === id);
  if (!template) throw new Error(`Unknown project template: ${id}`);
  return template;
}
