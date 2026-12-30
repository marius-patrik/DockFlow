import { foldText } from './fold-text';
import { type IconCategory, SLIDE_ICONS, type SlideIcon } from './part-01';

export function searchIcons(query: string, category?: IconCategory | 'all'): SlideIcon[] {
  const q = foldText(query);
  return SLIDE_ICONS.filter(
    (i) =>
      (!category || category === 'all' || i.category === category) &&
      (!q || foldText(`${i.title} ${i.keywords} ${i.category}`).includes(q)),
  );
}
