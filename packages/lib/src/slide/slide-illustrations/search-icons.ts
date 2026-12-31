import { foldText } from '@dockflow/lib/slide/slide-illustrations/fold-text';
import {
  type IconCategory,
  SLIDE_ICONS,
  type SlideIcon,
} from '@dockflow/lib/slide/slide-illustrations/part-01';

export function searchIcons(query: string, category?: IconCategory | 'all'): SlideIcon[] {
  const q = foldText(query);
  return SLIDE_ICONS.filter(
    (i) =>
      (!category || category === 'all' || i.category === category) &&
      (!q || foldText(`${i.title} ${i.keywords} ${i.category}`).includes(q)),
  );
}
