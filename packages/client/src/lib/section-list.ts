import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import type { SectionInfo } from '@dockflow/plugin-slide/functions/slide-view';
import { normalizeViewSettings } from './normalize-view-settings';

export function sectionList(deck: SlideDeck): SectionInfo[] {
  const s = normalizeViewSettings(deck.viewSettings);
  const order: string[] = [];
  const byName = new Map<string, number[]>();
  deck.slides.forEach((slide, i) => {
    const name = slide.section || 'Default Section';
    if (!byName.has(name)) {
      byName.set(name, []);
      order.push(name);
    }
    byName.get(name)?.push(i);
  });
  return order.map((name) => ({
    name,
    slideIndexes: byName.get(name) ?? [],
    count: byName.get(name)?.length ?? 0,
    collapsed: s.collapsedSections.includes(name),
  }));
}
