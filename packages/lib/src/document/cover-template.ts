import { COVER_TEMPLATES, type CoverTemplate } from '@dockflow/lib/document/insert-pages';

export function coverTemplate(id: unknown): CoverTemplate {
  return COVER_TEMPLATES.find((template) => template.id === id) ?? COVER_TEMPLATES[0]!;
}
