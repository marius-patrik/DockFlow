import {
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideShape,
  slideDeckSchema,
  slideMasterSchema,
  slideSchema,
} from '@dockflow/plugin-slide/functions/slide-model';
import JSZip from 'jszip';
import { decodeXml } from './decode-xml';
import { EMU_PER_INCH } from './emu-per-inch';
import { parseAnimations } from './parse-animations';
import { parseChart } from './parse-chart';
import { parseMasterTextStyles } from './parse-master-text-styles';
import { parseShape } from './parse-shape';
import { parseTable } from './parse-table';
import { parseTransition } from './parse-transition';
import { readNotes } from './read-notes';
import { xmlAttr } from './xml-attr';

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
    relMap.set(m[1] ?? '', m[2] ?? '');
  }
  const slideIdTags = [...presentation.matchAll(/<p:sldId[^>]*>/g)].map((m) => m[0]);
  const slidePaths = slideIdTags.length
    ? slideIdTags.map(
        (tag) => `ppt/${(relMap.get(xmlAttr(tag, 'r:id') ?? '') ?? '').replace(/^\//, '')}`,
      )
    : Object.keys(zip.files)
        .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
        .sort();
  const hiddenSlides = slideIdTags.map((tag) => xmlAttr(tag, 'show') === '0');

  const slides: Slide[] = [];
  for (const [index, path] of slidePaths.slice(0, 500).entries()) {
    const xml = await read(path);
    if (!xml) continue;
    const relsXml = await read(`${path.replace('slides/', 'slides/_rels/')}.rels`);
    const rels = new Map<string, string>();
    for (const m of (relsXml ?? '').matchAll(/Id="(rId\d+)"[^>]*Target="([^"]+)"/g)) {
      rels.set(m[1] ?? '', m[2] ?? '');
    }
    const bg = xml.match(/<p:bg>[\s\S]*?<a:srgbClr val="([0-9A-Fa-f]{6})"/);
    const shapes: SlideShape[] = [];
    for (const m of xml.matchAll(/<p:(sp|pic|cxnSp|graphicFrame)>([\s\S]*?)<\/p:\1>/g)) {
      let shape: SlideShape | null = null;
      if (m[1] === 'graphicFrame') {
        shape = parseTable(m[2] ?? '');
        if (!shape) {
          const chartId = m[2]!.match(/<c:chart[^>]*r:id="(rId\d+)"/)?.[1];
          const target = chartId ? rels.get(chartId) : undefined;
          const clean = target?.replace(/^\//, '').replace(/^\.\.\//, '');
          const chartPath = clean ? (clean.startsWith('ppt/') ? clean : `ppt/${clean}`) : undefined;
          shape = parseChart(m[2] ?? '', chartPath ? await read(chartPath) : undefined);
        }
      } else {
        shape = parseShape(m[2] ?? '', rels, media);
      }
      if (shape) shapes.push(shape);
    }
    const spids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => Number(m[1])).slice(1);
    parseAnimations(xml, shapes, spids);
    slides.push(
      slideSchema.parse({
        id: newSlideId(),
        background: bg ? `#${bg[1]!.toLowerCase()}` : '#ffffff',
        notes: await readNotes(zip, path, relsXml),
        layout: 'title-content',
        hidden: Boolean(hiddenSlides[index]) || /<p:sld[^>]*show="0"/.test(xml),
        transition: parseTransition(xml),
        shapes,
      }),
    );
  }
  if (slides.length === 0) throw new Error('No slides found in .pptx');
  // Master title/body level styles incl. bullet/numbering (§12).
  const masterPath = Object.keys(zip.files)
    .filter((path) => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(path))
    .sort()[0];
  const masterStyles = masterPath ? parseMasterTextStyles((await read(masterPath)) ?? '') : null;
  const importedMaster = masterStyles
    ? slideMasterSchema.parse({
        id: newSlideId(),
        name: 'Imported master',
        titleStyle: masterStyles.titleStyle,
        bodyStyles: masterStyles.bodyStyles,
      })
    : null;
  const core = await read('docProps/core.xml');
  const app = await read('docProps/app.xml');
  const coreField = (tag: string) => {
    const value = core?.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1];
    return value ? decodeXml(value) : '';
  };
  const title = coreField('dc:title');
  return slideDeckSchema.parse({
    title: title || fallbackTitle.replace(/\.pptx$/i, ''),
    properties: {
      author: coreField('dc:creator'),
      subject: coreField('dc:subject'),
      keywords: coreField('cp:keywords'),
      comments: coreField('dc:description'),
      category: coreField('cp:category'),
      status: coreField('cp:contentStatus'),
      company: (() => {
        const value = app?.match(/<Company>([\s\S]*?)<\/Company>/)?.[1];
        return value ? decodeXml(value) : '';
      })(),
    },
    final: false,
    pinned: false,
    widthIn,
    heightIn,
    theme: {
      name: 'Imported',
      background: slides[0]!.background,
      text: '#111111',
      accent: '#2563eb',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    masters: importedMaster ? [importedMaster] : [],
    activeMasterId: importedMaster?.id ?? '',
    footerText: '',
    showSlideNumber: false,
    showFooter: false,
    showDate: false,
    slides,
  });
}
