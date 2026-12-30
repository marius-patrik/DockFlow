import type { InspectorFinding } from '@dockflow/plugin-slide/functions/slide-file';
import { type SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

/** Document Inspector report, PowerPoint categories mapped to the deck model. */
export function inspectSlideDeck(deck: SlideDeck): InspectorFinding[] {
  let notes = 0;
  let hiddenSlides = 0;
  let hiddenShapes = 0;
  let offSlide = 0;
  let hyperlinks = 0;
  let missingAlt = 0;
  let images = 0;
  for (const slide of deck.slides) {
    if (slide.notes.trim()) notes += 1;
    if (slide.hidden) hiddenSlides += 1;
    for (const shape of slide.shapes) {
      if (shape.hidden) hiddenShapes += 1;
      if (
        shape.x + shape.w <= 0 ||
        shape.y + shape.h <= 0 ||
        shape.x >= deck.widthIn ||
        shape.y >= deck.heightIn
      )
        offSlide += 1;
      if (shape.hyperlink) hyperlinks += 1;
      if (shape.kind === 'image') {
        images += 1;
        if (!shape.altText.trim()) missingAlt += 1;
      }
    }
  }
  const propertyCount = Object.values(deck.properties).filter((v) => v.trim()).length;
  const findings: InspectorFinding[] = [
    { kind: 'notes', label: 'Speaker notes', count: notes, removable: true },
    { kind: 'hidden-slide', label: 'Hidden slides', count: hiddenSlides, removable: true },
    { kind: 'hidden-shape', label: 'Hidden shapes', count: hiddenShapes, removable: true },
    { kind: 'off-slide', label: 'Off-slide content', count: offSlide, removable: true },
    { kind: 'hyperlink', label: 'Hyperlinks', count: hyperlinks, removable: false },
    {
      kind: 'missing-alt-text',
      label: 'Images without alt text',
      count: missingAlt,
      removable: false,
    },
    { kind: 'embedded-image', label: 'Embedded images', count: images, removable: false },
    { kind: 'property', label: 'Document properties set', count: propertyCount, removable: true },
  ];
  return findings;
}
