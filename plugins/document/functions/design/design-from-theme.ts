import type { DocumentDesign } from '@dockflow/lib/document-types';
import type { DocumentTheme } from './design-catalogue';

export function designFromTheme(theme: DocumentTheme, current: DocumentDesign): DocumentDesign {
  return {
    ...current,
    themeId: theme.id,
    themeName: theme.name,
    colours: { ...theme.colours },
    fonts: { ...theme.fonts },
    effects: theme.effects,
    defaults: { ...current.defaults, fontFamily: theme.fonts.body },
  };
}
