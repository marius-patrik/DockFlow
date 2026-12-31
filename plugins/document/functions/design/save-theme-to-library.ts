import type { DocumentDesign } from '@dockflow/lib/document-types';
import type { SavedTheme } from './design-storage';

export function saveThemeToLibrary(
  library: SavedTheme[],
  name: string,
  design: DocumentDesign,
): SavedTheme[] {
  const clean = name.trim().slice(0, 80) || design.themeName;
  const entry: SavedTheme = {
    id: `saved-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: clean,
    design: { ...design, themeId: 'custom', themeName: clean },
  };
  return [...library.filter((theme) => theme.id !== entry.id), entry].slice(-100);
}
