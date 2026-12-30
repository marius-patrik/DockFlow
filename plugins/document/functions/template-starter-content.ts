import { type DocumentTemplate, TEMPLATE_STARTER_CONTENT } from './backstage';

/** Starter HTML for a template, or null when it cannot be created here. */
export function templateStarterContent(template: DocumentTemplate): string | null {
  if (template.custom) return null;
  return TEMPLATE_STARTER_CONTENT[template.id] ?? null;
}
