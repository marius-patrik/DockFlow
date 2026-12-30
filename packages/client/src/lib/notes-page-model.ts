import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';

export function notesPageModel(deck: SlideDeck, slideIndex: number) {
  const slide = deck.slides[Math.min(Math.max(0, slideIndex), deck.slides.length - 1)]!;
  return {
    slideIndex: deck.slides.indexOf(slide),
    title: slide.shapes.find((sh) => sh.role === 'title')?.text ?? '',
    notes: slide.notes,
    header: deck.headerFooter.notesHeaderText,
    footer: deck.headerFooter.notesFooterText || deck.footerText,
    showSlideNumber: deck.showSlideNumber,
    showDate: deck.showDate,
    widthIn: deck.widthIn,
    heightIn: deck.heightIn,
  };
}
