import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import type {
  PhotoAlbumImage,
  PhotoAlbumOptions,
} from '@dockflow/plugin-slide/functions/slide-insert';
import {
  blankDeck,
  makeSlide,
  makeSlideShape,
  makeSlideTransition,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';

/** Photo album: a new deck, images laid out per slide with captions. */
export function buildPhotoAlbumDeck(
  images: PhotoAlbumImage[],
  options: PhotoAlbumOptions,
): SlideDeck {
  const deck = blankDeck();
  deck.title = options.title || 'Photo album';
  const titleSlide: Slide = makeSlide({
    id: newSlideId(),
    background: '#111827',
    notes: '',
    layout: 'title',
    hidden: false,
    transition: makeSlideTransition({ kind: 'fade' }),
    shapes: [
      makeSlideShape({
        kind: 'text',
        role: 'title',
        name: 'Title',
        x: 0.7,
        y: 2.8,
        w: deck.widthIn - 1.4,
        h: 1.4,
        text: deck.title,
        fontSize: SLIDE_FONT_SIZE.display,
        bold: true,
        color: '#ffffff',
        align: 'center',
      }),
    ],
  });
  const slides: Slide[] = [titleSlide];
  const cols = options.perSlide === 4 ? 2 : options.perSlide;
  const rowsPerSlide = options.perSlide === 4 ? 2 : 1;
  for (let start = 0; start < images.length; start += options.perSlide) {
    const batch = images.slice(start, start + options.perSlide);
    const shapes: SlideShape[] = [];
    const cellW = (deck.widthIn - 1.2) / cols;
    const cellH = (deck.heightIn - 1.0) / rowsPerSlide;
    batch.forEach((image, i) => {
      const cx = 0.6 + (i % cols) * cellW;
      const cy = 0.5 + Math.floor(i / cols) * cellH;
      const captionH = options.captions && image.caption ? 0.45 : 0;
      shapes.push(
        makeSlideShape({
          kind: 'image',
          name: image.caption || `Photo ${start + i + 1}`,
          x: cx + 0.15,
          y: cy + 0.1,
          w: cellW - 0.3,
          h: cellH - 0.2 - captionH,
          rotation: image.rotation,
          imageDataUrl: image.dataUrl,
          altText: image.caption,
          imageBrightness: image.brightness,
          imageContrast: image.contrast,
          imageGrayscale: image.grayscale,
          frameShape: options.frameShape,
        }),
      );
      if (captionH) {
        shapes.push(
          makeSlideShape({
            kind: 'text',
            name: 'Caption',
            x: cx + 0.15,
            y: cy + cellH - captionH - 0.05,
            w: cellW - 0.3,
            h: captionH,
            text: image.caption,
            fontSize: SLIDE_FONT_SIZE.small,
            align: 'center',
          }),
        );
      }
    });
    slides.push(
      makeSlide({
        id: newSlideId(),
        background: '#ffffff',
        notes: '',
        layout: 'blank',
        hidden: false,
        transition: makeSlideTransition({ kind: 'fade' }),
        shapes,
      }),
    );
  }
  deck.slides = slides;
  return deck;
}
