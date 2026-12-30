import { ICON_CATALOGUE, type IconDefinition } from './shapes';

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function searchIcons(query: string): IconDefinition[] {
  const needle = fold(query.trim());
  if (!needle) return ICON_CATALOGUE;
  return ICON_CATALOGUE.filter(
    (entry) => fold(entry.id).includes(needle) || fold(entry.keywords).includes(needle),
  );
}
