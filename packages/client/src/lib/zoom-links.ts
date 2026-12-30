import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { type ZoomLink } from '@dockflow/plugin-slide/functions/slide-view';

export function zoomLinks(deck: SlideDeck): ZoomLink[] {
  const links: ZoomLink[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const sh of slide.shapes) {
      if (
        sh.linkKind === 'zoomSlide' ||
        sh.linkKind === 'zoomSection' ||
        sh.linkKind === 'zoomSummary'
      ) {
        links.push({
          slideIndex,
          shapeId: sh.id,
          kind: sh.linkKind,
          target: sh.linkTarget,
          returnToZoom: sh.actionKind === 'hyperlink' || sh.linkKind !== 'zoomSlide',
        });
      }
    }
  });
  return links;
}
