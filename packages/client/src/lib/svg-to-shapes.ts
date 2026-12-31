import {
  makeSlideShape,
  type SlideDeck,
  type SlideShape,
} from '@dockflow/plugin-slide/functions/slide-model';

/** Convert basic SVG elements to slide shapes (rect/circle/ellipse/line/text). */
export function svgToShapes(svg: string, deck: SlideDeck): SlideShape[] {
  const shapes: SlideShape[] = [];
  const num = (attrs: string, key: string, fallback: number) => {
    const m = attrs.match(new RegExp(`${key}\\s*=\\s*"([\\d.]+)"`));
    return m ? Number(m[1]) : fallback;
  };
  const fill = (attrs: string) => attrs.match(/fill\s*=\s*"([^"]+)"/)?.[1] || '#2563eb';
  const scale = Math.min(deck.widthIn, deck.heightIn) / 400;
  for (const m of svg.matchAll(/<(rect|circle|ellipse|line)\b([^>]*)\/?>/g)) {
    const [, tag, attrs = ''] = m;
    if (tag === 'rect') {
      shapes.push(
        makeSlideShape({
          kind: 'rect',
          x: num(attrs, 'x', 0) * scale + 1,
          y: num(attrs, 'y', 0) * scale + 1,
          w: Math.max(0.1, num(attrs, 'width', 100) * scale),
          h: Math.max(0.1, num(attrs, 'height', 60) * scale),
          fill: fill(attrs),
        }),
      );
    } else if (tag === 'circle' || tag === 'ellipse') {
      const rx = num(attrs, tag === 'circle' ? 'r' : 'rx', 40) * scale;
      const ry = num(attrs, tag === 'circle' ? 'r' : 'ry', 40) * scale;
      shapes.push(
        makeSlideShape({
          kind: 'ellipse',
          x: num(attrs, 'cx', 100) * scale + 1 - rx,
          y: num(attrs, 'cy', 100) * scale + 1 - ry,
          w: Math.max(0.1, rx * 2),
          h: Math.max(0.1, ry * 2),
          fill: fill(attrs),
        }),
      );
    } else {
      shapes.push(
        makeSlideShape({
          kind: 'line',
          x: num(attrs, 'x1', 0) * scale + 1,
          y: num(attrs, 'y1', 0) * scale + 1,
          w: Math.max(0.1, Math.abs(num(attrs, 'x2', 100) - num(attrs, 'x1', 0)) * scale),
          h: 0.05,
          lineColor: attrs.match(/stroke\s*=\s*"([^"]+)"/)?.[1] || '#111111',
        }),
      );
    }
    if (shapes.length >= 200) break;
  }
  for (const m of svg.matchAll(/<text\b([^>]*)>([^<]+)<\/text>/g)) {
    shapes.push(
      makeSlideShape({
        kind: 'text',
        x: num(m[1] ?? '', 'x', 0) * scale + 1,
        y: num(m[1] ?? '', 'y', 0) * scale + 1,
        w: 3,
        h: 0.5,
        text: (m[2] ?? '').trim(),
        fill: 'transparent',
        color: fill(m[1] ?? ''),
      }),
    );
    if (shapes.length >= 200) break;
  }
  return shapes;
}
