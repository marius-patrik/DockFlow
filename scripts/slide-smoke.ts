import { blankDeck, slideDeckSchema } from '../src/lib/slide-model';
import { exportDeckToPptx, importPptxToDeck } from '../src/server/slide-pptx';

const deck = blankDeck();
deck.title = 'Smoke deck';
deck.slides[0].shapes.push({
  id: 'shape1',
  kind: 'ellipse',
  x: 2,
  y: 3,
  w: 2.5,
  h: 1.5,
  rotation: 15,
  text: 'Ellipse label',
  fontSize: 18,
  bold: false,
  italic: true,
  color: '#ffffff',
  fill: '#2563eb',
  lineColor: '#1e3a8a',
  align: 'center',
});
deck.slides.push({
  id: 'slide2',
  background: '#111827',
  notes: 'speaker notes',
  shapes: [
    {
      id: 'shape2',
      kind: 'text',
      x: 1,
      y: 1,
      w: 8,
      h: 1,
      rotation: 0,
      text: 'Second slide',
      fontSize: 32,
      bold: true,
      italic: false,
      color: '#f9fafb',
      fill: 'transparent',
      lineColor: 'transparent',
      align: 'left',
    },
  ],
});

const bytes = await exportDeckToPptx(deck);
if (bytes.length < 1000 || bytes.subarray(0, 2).toString() !== 'PK') {
  throw new Error(`export not a pptx zip (${bytes.length} bytes)`);
}
const back = slideDeckSchema.parse(await importPptxToDeck(bytes, 'smoke.pptx'));
if (back.slides.length !== 2) throw new Error(`expected 2 slides, got ${back.slides.length}`);
const texts = back.slides.flatMap((s) => s.shapes.map((sh) => sh.text));
for (const expected of ['Untitled presentation', 'Ellipse label', 'Second slide']) {
  if (!texts.some((t) => t.includes(expected))) {
    throw new Error(`round-trip lost "${expected}": ${JSON.stringify(texts)}`);
  }
}
const ellipse = back.slides[0].shapes.find((s) => s.text.includes('Ellipse'));
if (!ellipse || Math.abs(ellipse.x - 2) > 0.05) throw new Error('ellipse geometry lost');
console.log(
  `slide-smoke ok: ${bytes.length} bytes, ${back.slides.length} slides, texts=${texts.length}`,
);
