import { createDocument, defaultAppearance, newId } from '../src/lib/illustrator/model';
import { exportSvg, importSvg, parsePathData } from '../src/lib/illustrator/svg';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};
const doc = importSvg(
  `<svg viewBox="0 0 400 300"><g transform="translate(10 20)"><rect x="0" y="0" width="100" height="50" fill="#ff0000"/><circle cx="200" cy="100" r="40" fill="none" stroke="#0000ff" stroke-width="3"/><path d="M 0 200 C 50 150, 100 250, 150 200 L 200 200 Z" fill="#00ff00"/><text x="20" y="280" font-size="24">Hello</text></g></svg>`,
);
check('import nodes', doc.nodes.length === 4);
check('artboard from viewBox', doc.artboards[0].width === 400 && doc.artboards[0].height === 300);
check('transform applied', JSON.stringify(doc.nodes[0]).includes('"x":10'));
const svg = exportSvg(doc);
check('export svg', svg.includes('<svg') && svg.includes('<path') && svg.includes('Hello'));
const roundTrip = importSvg(svg);
check('round trip nodes', roundTrip.nodes.length >= 3);
check('path parse cubic', parsePathData('M0 0 C10 0 10 10 20 10 Z')[0].closed);
check('path parse relative', parsePathData('m10 10 l20 0 v20 h-20 z')[0].anchors.length === 4);

// Clipper2 boolean through the same WASM the server router uses.
const clipperModule = await import('clipper2-wasm/dist/es/clipper2z.js');
const c = await clipperModule.default();
const mk = (rings: [number, number][][]) => {
  const paths = new c.PathsD();
  for (const ring of rings) {
    const path = new c.PathD();
    for (const [x, y] of ring) path.push_back(new c.PointD(x, y, 0));
    paths.push_back(path);
  }
  return paths;
};
const union = c.UnionD(
  mk([
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ],
  ]),
  mk([
    [
      [5, 5],
      [15, 5],
      [15, 15],
      [5, 15],
    ],
  ]),
  c.FillRule.NonZero,
  3,
);
check('clipper2 union one ring', union.size() === 1 && union.get(0).size() === 8);
const difference = c.DifferenceD(
  mk([
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ],
  ]),
  mk([
    [
      [2, 2],
      [8, 2],
      [8, 8],
      [2, 8],
    ],
  ]),
  c.FillRule.NonZero,
  3,
);
check('clipper2 difference hole', difference.size() === 2);

// HarfBuzz shaping with a system font (server path).
import { existsSync, readFileSync } from 'node:fs';

const fontPath = [
  '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
].find((p) => existsSync(p));
if (fontPath) {
  const hb = await import('harfbuzzjs');
  const data = readFileSync(fontPath);
  const blob = new hb.Blob(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  const face = new hb.Face(blob, 0);
  const font = new hb.Font(face);
  const buffer = new hb.Buffer();
  buffer.addText('ffi AV');
  buffer.guessSegmentProperties();
  hb.shape(font, buffer);
  const infos = buffer.getGlyphInfos();
  check('harfbuzz shapes glyphs', infos.length > 0 && infos.length <= 6);
  check('harfbuzz glyph outline', font.glyphToPath(infos[0].codepoint).length > 0);
} else {
  console.log('skip harfbuzz (no system font)');
}
const fresh = createDocument();
fresh.nodes.push({
  kind: 'shape',
  id: newId(),
  name: 'rect',
  shape: 'rect',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
});
check('export shape as path', exportSvg(fresh).includes('M 0 0'));
if (failures) process.exit(1);
console.log('illustrator smoke: all ok');
