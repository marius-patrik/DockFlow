import type { SavedTheme } from './design-storage';
import { normalizeDocumentDesign } from './normalize-document-design';
import { recordOf } from './record-of';
import { textOf } from './text-of';

export function normalizeSavedThemes(value: unknown): SavedTheme[] {
  if (!Array.isArray(value)) return [];
  const themes: SavedTheme[] = [];
  for (const entry of value.slice(0, 100)) {
    const raw = recordOf(entry);
    const name = textOf(raw.name, '', 80);
    if (!name) continue;
    themes.push({
      id: textOf(raw.id, `saved-${themes.length + 1}`, 80),
      name,
      design: normalizeDocumentDesign(raw.design),
    });
  }
  return themes;
}
