import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import { newSlideId, type Slide, type SlideDeck, type SlideShape } from '../lib/slide-model';

const hex = (c: string) => c.replace('#', '').slice(0, 6).toUpperCase() || 'FFFFFF';
const solid = (c: string) => c && c !== 'transparent';

/** Deck -> .pptx bytes (PptxGenJS). */
export async function exportDeckToPptx(deck: SlideDeck): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'DOCKFLOW', width: deck.widthIn, height: deck.heightIn });
  pptx.layout = 'DOCKFLOW';
  pptx.title = deck.title;
  for (const slide of deck.slides) {
    const s = pptx.addSlide();
    if (solid(slide.background)) s.background = { color: hex(slide.background) };
    for (const shape of slide.shapes) {
      const base = { x: shape.x, y: shape.y, w: shape.w, h: shape.h, rotate: shape.rotation };
      if (shape.kind === 'image' && shape.imageDataUrl) {
        s.addImage({ ...base, data: shape.imageDataUrl });
      } else if (shape.kind === 'line') {
        s.addShape(pptx.shapes.LINE, {
          ...base,
          line: { color: hex(solid(shape.lineColor) ? shape.lineColor : shape.color), width: 2 },
        });
      } else {
        s.addShape(shape.kind === 'ellipse' ? pptx.shapes.OVAL : pptx.shapes.RECTANGLE, {
          ...base,
          fill: solid(shape.fill) ? { color: hex(shape.fill) } : { type: 'none' },
          line: solid(shape.lineColor)
            ? { color: hex(shape.lineColor), width: 1.5 }
            : { type: 'none' },
        });
        if (shape.text) {
          s.addText(shape.text, {
            ...base,
            fontSize: shape.fontSize,
            bold: shape.bold,
            italic: shape.italic,
            color: hex(shape.color),
            align: shape.align,
            valign: 'top',
            margin: 0.05,
          });
        }
      }
    }
    if (slide.notes) s.addNotes(slide.notes);
  }
  const out = await pptx.write({ outputType: 'nodebuffer' });
  return out as Buffer;
}

// --- Import: PresentationML parse -------------------------------------------

const EMU_PER_INCH = 914400;
const attr = (xml: string, name: string) => xml.match(new RegExp(`${name}="([^"]*)"`))?.[1];
const decodeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

function shapeText(xml: string): { text: string; fontSize: number; bold: boolean; color?: string } {
  const paras = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((p) =>
    [...p[1].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((t) => decodeXml(t[1])).join(''),
  );
  const sz = xml.match(/sz="(\d+)"/);
  const color = xml.match(/<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"/);
  return {
    text: paras.join('\n'),
    fontSize: sz ? Number(sz[1]) / 100 : 24,
    bold: /b="1"/.test(xml),
    color: color ? `#${color[1].toLowerCase()}` : undefined,
  };
}

function parseShape(
  xml: string,
  rels: Map<string, string>,
  media: Map<string, string>,
): SlideShape | null {
  const off = xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
  const ext = xml.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
  if (!off || !ext) return null;
  const prst = attr(xml, 'prst');
  const rot = Number(attr(xml, 'rot') ?? 0) / 60000;
  const fillMatch = xml.match(/<p:spPr>[\s\S]*?<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"/);
  const base: SlideShape = {
    id: newSlideId(),
    kind: prst === 'ellipse' ? 'ellipse' : prst === 'line' ? 'line' : 'rect',
    x: Number(off[1]) / EMU_PER_INCH,
    y: Number(off[2]) / EMU_PER_INCH,
    w: Math.max(0.05, Number(ext[1]) / EMU_PER_INCH),
    h: Math.max(0.02, Number(ext[2]) / EMU_PER_INCH),
    rotation: rot,
    text: '',
    fontSize: 24,
    bold: false,
    italic: /i="1"/.test(xml),
    color: '#111111',
    fill: fillMatch ? `#${fillMatch[1].toLowerCase()}` : 'transparent',
    lineColor: 'transparent',
    align: 'left',
  };
  const blip = xml.match(/r:embed="(rId\d+)"/);
  if (blip) {
    const target = rels.get(blip[1]);
    const dataUrl = target ? media.get(target.split('/').pop() ?? '') : undefined;
    if (dataUrl) return { ...base, kind: 'image', imageDataUrl: dataUrl };
  }
  const t = shapeText(xml);
  if (t.text) {
    base.kind = base.fill === 'transparent' && base.kind === 'rect' ? 'text' : base.kind;
    base.text = t.text;
    base.fontSize = t.fontSize;
    base.bold = t.bold;
    if (t.color && base.fill === 'transparent') base.color = t.color;
    const algn = attr(xml, 'algn');
    base.align = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left';
  }
  return base;
}

/** .pptx bytes -> deck. Slides in presentation order. */
export async function importPptxToDeck(bytes: Buffer, fallbackTitle: string): Promise<SlideDeck> {
  const zip = await JSZip.loadAsync(bytes);
  const read = async (path: string) => zip.file(path)?.async('string');
  const presentation = await read('ppt/presentation.xml');
  if (!presentation) throw new Error('Not a valid .pptx (missing ppt/presentation.xml)');
  const size = presentation.match(/<p:sldSz cx="(\d+)" cy="(\d+)"/);
  const widthIn = size ? Number(size[1]) / EMU_PER_INCH : 13.333;
  const heightIn = size ? Number(size[2]) / EMU_PER_INCH : 7.5;

  const media = new Map<string, string>();
  for (const path of Object.keys(zip.files)) {
    if (!path.startsWith('ppt/media/')) continue;
    const ext = path.split('.').pop()?.toLowerCase() ?? 'png';
    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
    const b64 = await zip.file(path)?.async('base64');
    if (b64 && b64.length < 8_000_000) {
      media.set(path.split('/').pop() ?? path, `data:${mime};base64,${b64}`);
    }
  }

  const presRels = await read('ppt/_rels/presentation.xml.rels');
  const relMap = new Map<string, string>();
  for (const m of (presRels ?? '').matchAll(/Id="(rId\d+)"[^>]*Target="([^"]+)"/g)) {
    relMap.set(m[1], m[2]);
  }
  const slideIds = [...presentation.matchAll(/<p:sldId[^>]*r:id="(rId\d+)"/g)].map((m) => m[1]);
  const slidePaths = slideIds.length
    ? slideIds.map((id) => `ppt/${(relMap.get(id) ?? '').replace(/^\//, '')}`)
    : Object.keys(zip.files)
        .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
        .sort();

  const slides: Slide[] = [];
  for (const path of slidePaths.slice(0, 500)) {
    const xml = await read(path);
    if (!xml) continue;
    const relsXml = await read(`${path.replace('slides/', 'slides/_rels/')}.rels`);
    const rels = new Map<string, string>();
    for (const m of (relsXml ?? '').matchAll(/Id="(rId\d+)"[^>]*Target="([^"]+)"/g)) {
      rels.set(m[1], m[2]);
    }
    const bg = xml.match(/<p:bg>[\s\S]*?<a:srgbClr val="([0-9A-Fa-f]{6})"/);
    const shapes: SlideShape[] = [];
    for (const m of xml.matchAll(/<p:(sp|pic|cxnSp)>([\s\S]*?)<\/p:\1>/g)) {
      const shape = parseShape(m[2], rels, media);
      if (shape) shapes.push(shape);
    }
    slides.push({
      id: newSlideId(),
      background: bg ? `#${bg[1].toLowerCase()}` : '#ffffff',
      notes: '',
      shapes,
    });
  }
  if (slides.length === 0) throw new Error('No slides found in .pptx');
  const core = await read('docProps/core.xml');
  const title = core?.match(/<dc:title>([\s\S]*?)<\/dc:title>/)?.[1];
  return {
    title: title ? decodeXml(title) : fallbackTitle.replace(/\.pptx$/i, ''),
    widthIn,
    heightIn,
    slides,
  };
}
