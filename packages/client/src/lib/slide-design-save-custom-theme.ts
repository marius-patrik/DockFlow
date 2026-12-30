import { makeTheme } from './slide-design-make-theme';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function saveCustomTheme(deck: SlideDeck, name: string): SlideDeck {
  const theme = makeTheme({ ...deck.theme, name: name.trim() || deck.theme.name });
  return {
    ...deck,
    customThemes: [...deck.customThemes.filter((t) => t.name !== theme.name), theme].slice(-50),
  };
}
