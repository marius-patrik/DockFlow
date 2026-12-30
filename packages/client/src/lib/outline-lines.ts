import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import type { OutlineLine } from '@dockflow/plugin-slide/functions/slide-view';
import { normalizeViewSettings } from './normalize-view-settings';

export function outlineLines(deck: SlideDeck): OutlineLine[] {
  const s = normalizeViewSettings(deck.viewSettings);
  const collapsed = new Set(s.outlineCollapsedLevels);
  const lines: OutlineLine[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      if (shape.role !== 'title' && shape.role !== 'body') continue;
      shape.text.split('\n').forEach((text, lineIndex) => {
        const level = shape.role === 'title' ? 0 : 1 + (shape.listLevels[lineIndex] ?? 0);
        lines.push({
          slideIndex,
          slideId: slide.id,
          shapeId: shape.id,
          lineIndex,
          level,
          text,
          isTitle: shape.role === 'title',
          hidden: slide.hidden,
          collapsed: [...collapsed].some((c) => level > c),
        });
      });
    }
  });
  return lines;
}
