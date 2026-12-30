import type { TemplateDef } from './lifecycle-templates';
import { normalizeDocument } from './model';

export function normalizeTemplates(input: unknown): TemplateDef[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (t): t is TemplateDef =>
        !!t && typeof t === 'object' && typeof (t as TemplateDef).name === 'string',
    )
    .slice(0, 200)
    .map((t) => ({
      ...t,
      builtin: false,
      document: normalizeDocument(t.document),
      preview: t.preview ?? { colors: ['#cccccc'], aspect: 1, label: t.name },
    }));
}
