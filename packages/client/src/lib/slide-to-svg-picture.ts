import {
  makeSlideShape,
  type Slide,
  type SlideDeck,
} from '@dockflow/plugin-slide/functions/slide-model';
import { escapeXml } from './slide-clipboard-escape-xml';

export function slideToSvgPicture(slide: Slide, deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>) {
  const w = Math.round(deck.widthIn * 96);
  const h = Math.round(deck.heightIn * 96);
  const parts = slide.shapes
    .filter((s) => !s.hidden)
    .map((s) => {
      const x = Math.round(s.x * 96);
      const y = Math.round(s.y * 96);
      const sw = Math.round(s.w * 96);
      const sh = Math.round(s.h * 96);
      const fill = s.fill === 'transparent' ? 'none' : s.fill;
      const text = s.text
        ? `<text x="${x + 8}" y="${y + s.fontSize}" font-family="${escapeXml(s.fontFamily)}" font-size="${s.fontSize}" font-weight="${s.bold ? 'bold' : 'normal'}" fill="${s.color}">${escapeXml(s.text.split('\n')[0] ?? '')}</text>`
        : '';
      return `<rect x="${x}" y="${y}" width="${sw}" height="${sh}" fill="${fill}"/>${text}`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${slide.background}"/>${parts}</svg>`;
  return makeSlideShape({
    kind: 'image',
    name: 'Picture of slide',
    x: 1,
    y: 1,
    w: deck.widthIn - 2,
    h: deck.heightIn - 2,
    imageDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  });
}
