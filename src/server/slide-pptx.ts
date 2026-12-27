import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import {
  makeSlideShape,
  newSlideId,
  type Slide,
  type SlideDeck,
  type SlideShape,
  type SlideTransition,
} from '../lib/slide-model';

const hex = (c: string) => c.replace('#', '').slice(0, 6).toUpperCase() || 'FFFFFF';
const solid = (c: string) => Boolean(c) && c !== 'transparent';
const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SHAPE_NAMES: Record<string, string> = {
  rect: 'rect',
  ellipse: 'ellipse',
  triangle: 'triangle',
  diamond: 'diamond',
  arrow: 'rightArrow',
  star: 'star5',
  line: 'line',
};

function transitionXml(t: SlideTransition): string {
  if (t.kind === 'none' && t.advanceAfterMs <= 0) return '';
  const advClick = t.advanceOnClick ? 1 : 0;
  const advTm = t.advanceAfterMs > 0 ? ` advTm="${t.advanceAfterMs}"` : '';
  const inner =
    t.kind === 'fade'
      ? '<p:fade/>'
      : t.kind === 'push'
        ? '<p:push dir="l"/>'
        : t.kind === 'wipe'
          ? '<p:wipe dir="l"/>'
          : t.kind === 'zoom'
            ? '<p:zoom/>'
            : t.kind === 'dissolve'
              ? '<p:dissolve/>'
              : t.kind === 'split'
                ? '<p:split orient="horz" dir="out"/>'
                : '<p:fade/>';
  return `<p:transition spd="med" advClick="${advClick}"${advTm} dur="${t.durationMs}">${inner}</p:transition>`;
}

const PRESET_IDS: Record<string, number> = { appear: 1, 'fly-in': 5, fade: 10, wipe: 22, zoom: 23 };

function effectXml(
  shape: SlideShape,
  spid: number,
  nodeId: () => number,
  nodeType: string,
): string {
  const a = shape.animation;
  const preset = PRESET_IDS[a.effect] ?? 10;
  const filter =
    a.effect === 'wipe'
      ? 'wipe(left)'
      : a.effect === 'zoom'
        ? 'fade'
        : a.effect === 'fly-in'
          ? 'fade'
          : 'fade';
  const setId = nodeId();
  const animId = nodeId();
  return `<p:par><p:cTn id="${nodeId()}" presetID="${preset}" presetClass="entr" presetSubtype="0" fill="hold" grpId="0" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${a.delayMs}"/></p:stCondLst><p:childTnLst><p:set><p:cBhv><p:cTn id="${setId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhv><p:to><p:strVal val="visible"/></p:to></p:set><p:animEffect transition="in" filter="${filter}"><p:cBhv><p:cTn id="${animId}" dur="${a.durationMs}"/></p:cBhv><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:animEffect></p:childTnLst></p:cTn></p:par>`;
}

/** Entrance-animation timing tree (mainSeq) for one slide, or '' if none. */
function timingXml(slide: Slide, spids: number[]): string {
  const animated = slide.shapes
    .map((shape, i) => ({ shape, spid: spids[i] }))
    .filter(({ shape, spid }) => shape.animation.effect !== 'none' && spid !== undefined);
  if (animated.length === 0) return '';
  let nextId = 3;
  const nodeId = () => nextId++;
  const groups: (typeof animated)[] = [];
  for (const item of animated) {
    if (item.shape.animation.start === 'on-click' || groups.length === 0) groups.push([item]);
    else groups[groups.length - 1].push(item);
  }
  const clickPars = groups
    .map((group) => {
      const effects = group
        .map((item, i) =>
          effectXml(
            item.shape,
            item.spid as number,
            nodeId,
            i === 0
              ? 'clickEffect'
              : item.shape.animation.start === 'after-previous'
                ? 'afterEffect'
                : 'withEffect',
          ),
        )
        .join('');
      return `<p:par><p:cTn id="${nodeId()}" fill="hold"><p:stCondLst><p:cond delay="indefinite" evt="onClick"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:stCondLst><p:childTnLst><p:par><p:cTn id="${nodeId()}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effects}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`;
    })
    .join('');
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${clickPars}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrevClick" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onClick" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
}

/** Deck -> .pptx bytes (PptxGenJS + transition/animation XML injection). */
export async function exportDeckToPptx(deck: SlideDeck): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'DOCKFLOW', width: deck.widthIn, height: deck.heightIn });
  pptx.layout = 'DOCKFLOW';
  pptx.title = deck.title;
  pptx.theme = { headFontFace: deck.theme.headingFont, bodyFontFace: deck.theme.bodyFont };
  for (const [slideIndex, slide] of deck.slides.entries()) {
    const s = pptx.addSlide();
    if (slide.hidden) s.hidden = true;
    if (solid(slide.background)) s.background = { color: hex(slide.background) };
    for (const shape of slide.shapes) {
      const base: Record<string, unknown> = {
        x: shape.x,
        y: shape.y,
        w: shape.w,
        h: shape.h,
        rotate: shape.rotation,
        flipH: shape.flipH,
        flipV: shape.flipV,
        objectName: shape.name || shape.kind,
        altText: shape.altText || undefined,
        hyperlink: shape.hyperlink ? { url: shape.hyperlink } : undefined,
      };
      const transparency = Math.round((1 - shape.opacity) * 100);
      if (shape.kind === 'image' && shape.imageDataUrl) {
        s.addImage({ ...base, data: shape.imageDataUrl, transparency } as never);
      } else if (shape.kind === 'table' && shape.table) {
        const rows = shape.table.rows.map((row, r) =>
          row.map((cell) => ({
            text: cell,
            options: {
              bold: shape.table?.headerRow && r === 0,
              color: hex(shape.table?.headerRow && r === 0 ? '#ffffff' : shape.color),
              fill: {
                color: hex(
                  shape.table?.headerRow && r === 0
                    ? deck.theme.accent
                    : shape.table?.bandedRows && r % 2 === 0
                      ? '#eef2ff'
                      : '#ffffff',
                ),
              },
              fontFace: shape.fontFamily,
              fontSize: Math.min(shape.fontSize, 18),
            },
          })),
        );
        s.addTable(
          rows as never,
          { ...base, colW: shape.w / Math.max(1, shape.table.rows[0]?.length ?? 1) } as never,
        );
      } else if (shape.kind === 'chart' && shape.chart) {
        const data = shape.chart.series.map((series) => ({
          name: series.name,
          labels: shape.chart?.categories ?? [],
          values: series.values,
        }));
        s.addChart(shape.chart.chartType as never, data, {
          ...base,
          chartColors: shape.chart.series.map((series) => hex(series.color)),
          showLegend: shape.chart.series.length > 1,
          showTitle: Boolean(shape.text),
          title: shape.text || undefined,
        } as never);
      } else {
        const line = solid(shape.lineColor)
          ? {
              color: hex(shape.lineColor),
              width: shape.lineWidth,
              dashType: shape.dash === 'dash' ? 'dash' : shape.dash === 'dot' ? 'sysDot' : 'solid',
              transparency,
            }
          : shape.kind === 'line'
            ? { color: hex(shape.color), width: shape.lineWidth, transparency }
            : { type: 'none' };
        const fill =
          shape.kind === 'line' || !solid(shape.fill)
            ? { type: 'none' }
            : { color: hex(shape.fill), transparency };
        const shapeName = SHAPE_NAMES[shape.kind] ?? 'rect';
        if (shape.text || shape.kind === 'text') {
          s.addText(shape.text, {
            ...base,
            shape: shapeName,
            fill,
            line,
            fontFace: shape.fontFamily,
            fontSize: shape.fontSize,
            bold: shape.bold,
            italic: shape.italic,
            underline: shape.underline ? { style: 'sng' } : undefined,
            strike: shape.strike ? 'sngStrike' : undefined,
            color: hex(shape.color),
            align: shape.align,
            valign: shape.valign,
            lineSpacingMultiple: shape.lineHeight,
            margin: 0.05,
            transparency,
          } as never);
        } else {
          s.addShape(shapeName as never, { ...base, fill, line } as never);
        }
      }
    }
    if (deck.showFooter && deck.footerText) {
      s.addText(deck.footerText, {
        x: 0.5,
        y: deck.heightIn - 0.45,
        w: deck.widthIn / 2,
        h: 0.3,
        fontSize: 12,
        color: hex(deck.theme.text),
      });
    }
    if (deck.showDate) {
      s.addText(new Date().toLocaleDateString('en-GB'), {
        x: deck.widthIn / 2,
        y: deck.heightIn - 0.45,
        w: deck.widthIn / 2 - 1,
        h: 0.3,
        fontSize: 12,
        align: 'right',
        color: hex(deck.theme.text),
      });
    }
    if (deck.showSlideNumber) {
      s.slideNumber = {
        x: deck.widthIn - 0.9,
        y: deck.heightIn - 0.45,
        w: 0.5,
        h: 0.3,
        fontSize: 12,
        color: hex(deck.theme.text),
      };
    }
    void slideIndex;
    if (slide.notes) s.addNotes(slide.notes);
  }
  const out = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;

  // Inject transitions + entrance animations (PptxGenJS has no API for them).
  const needsInjection = deck.slides.some(
    (slide) =>
      transitionXml(slide.transition) !== '' ||
      slide.shapes.some(
        (shape) => shape.animation.effect !== 'none' || shape.hidden || shape.altText,
      ),
  );
  if (!needsInjection) return out;
  const zip = await JSZip.loadAsync(out);
  for (const [index, slide] of deck.slides.entries()) {
    const path = `ppt/slides/slide${index + 1}.xml`;
    const file = zip.file(path);
    if (!file) continue;
    let xml = await file.async('string');
    // First cNvPr is the shape-tree group; the rest are shapes in order.
    const spids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => Number(m[1])).slice(1);
    let shapeCursor = -1;
    xml = xml.replace(/<p:cNvPr id="\d+"[^>]*>/g, (tag) => {
      const shape = slide.shapes[shapeCursor++];
      if (!shape) return tag;
      let next = tag;
      if (shape.hidden && !next.includes('hidden=')) next = next.replace(/>$/, ' hidden="1">');
      // PptxGenJS only writes alt text for images/charts; set descr for all.
      if (shape.altText && !next.includes('descr=')) {
        next = next.replace(/>$/, ` descr="${escapeXml(shape.altText)}">`);
      }
      return next;
    });
    const injection = transitionXml(slide.transition) + timingXml(slide, spids);
    if (injection) xml = xml.replace('</p:sld>', `${injection}</p:sld>`);
    zip.file(path, xml);
  }
  return zip.generateAsync({ type: 'nodebuffer' });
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
const textRuns = (xml: string) =>
  [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)]
    .map((p) => [...p[1].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((t) => decodeXml(t[1])).join(''))
    .join('\n');

function parseTransition(xml: string): Slide['transition'] {
  const block = xml.match(/<p:transition([^>]*)>([\s\S]*?)<\/p:transition>/);
  if (!block) return { kind: 'none', durationMs: 700, advanceOnClick: true, advanceAfterMs: 0 };
  const kind = block[2].includes('<p:push')
    ? 'push'
    : block[2].includes('<p:wipe')
      ? 'wipe'
      : block[2].includes('<p:zoom')
        ? 'zoom'
        : block[2].includes('<p:dissolve')
          ? 'dissolve'
          : block[2].includes('<p:split')
            ? 'split'
            : 'fade';
  return {
    kind,
    durationMs: Number(attr(block[1], 'dur') ?? 700),
    advanceOnClick: attr(block[1], 'advClick') !== '0',
    advanceAfterMs: Number(attr(block[1], 'advTm') ?? 0),
  } as Slide['transition'];
}

function parseAnimations(xml: string, shapes: SlideShape[], spids: number[]): void {
  const timing = xml.match(/<p:timing>([\s\S]*?)<\/p:timing>/)?.[1];
  if (!timing) return;
  const byPreset = Object.fromEntries(Object.entries(PRESET_IDS).map(([k, v]) => [v, k]));
  for (const m of timing.matchAll(
    /presetID="(\d+)"[^>]*nodeType="(clickEffect|withEffect|afterEffect)"[\s\S]*?<p:spTgt spid="(\d+)"/g,
  )) {
    const index = spids.indexOf(Number(m[3]));
    const shape = shapes[index];
    if (!shape) continue;
    const dur = m[0].match(/<p:animEffect[^>]*>[\s\S]*?dur="(\d+)"/)?.[1];
    shape.animation = {
      effect: (byPreset[Number(m[1])] ?? 'fade') as SlideShape['animation']['effect'],
      start:
        m[2] === 'clickEffect'
          ? 'on-click'
          : m[2] === 'afterEffect'
            ? 'after-previous'
            : 'with-previous',
      durationMs: Number(dur ?? 500),
      delayMs: 0,
    };
  }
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
  const kind =
    prst === 'ellipse'
      ? 'ellipse'
      : prst === 'triangle'
        ? 'triangle'
        : prst === 'diamond'
          ? 'diamond'
          : prst === 'rightArrow'
            ? 'arrow'
            : prst?.startsWith('star')
              ? 'star'
              : prst === 'line'
                ? 'line'
                : 'rect';
  const fillMatch = xml.match(/<p:spPr>[\s\S]*?<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"/);
  const lineBlock = xml.match(/<a:ln([^>]*)>([\s\S]*?)<\/a:ln>/);
  const lineColor = lineBlock?.[2].match(/<a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
  const alpha = xml.match(/<a:alpha val="(\d+)"/)?.[1];
  const cNvPr = xml.match(/<p:cNvPr[^>]*>/)?.[0] ?? '';
  const hlinkId = xml.match(/<a:hlinkClick r:id="(rId\d+)"/)?.[1];
  const shape = makeSlideShape({
    kind: kind as SlideShape['kind'],
    x: Number(off[1]) / EMU_PER_INCH,
    y: Number(off[2]) / EMU_PER_INCH,
    w: Math.max(0.05, Number(ext[1]) / EMU_PER_INCH),
    h: Math.max(0.02, Number(ext[2]) / EMU_PER_INCH),
    rotation: Number(attr(xml, 'rot') ?? 0) / 60000,
    flipH: attr(xml, 'flipH') === '1',
    flipV: attr(xml, 'flipV') === '1',
    name: decodeXml(attr(cNvPr, 'name') ?? ''),
    altText: decodeXml(attr(cNvPr, 'descr') ?? ''),
    hidden: attr(cNvPr, 'hidden') === '1',
    fill: fillMatch ? `#${fillMatch[1].toLowerCase()}` : 'transparent',
    lineColor: lineColor ? `#${lineColor.toLowerCase()}` : 'transparent',
    lineWidth: lineBlock ? Number(attr(lineBlock[1], 'w') ?? 12700) / 12700 : 1.5,
    dash: /prstDash val="(dash|lgDash)"/.test(xml)
      ? 'dash'
      : /prstDash val="(dot|sysDot)"/.test(xml)
        ? 'dot'
        : 'solid',
    opacity: alpha ? Number(alpha) / 100000 : 1,
    hyperlink: hlinkId ? (rels.get(hlinkId) ?? '') : '',
    italic: /i="1"/.test(xml),
    underline: /u="sng"/.test(xml),
    strike: /strike="sngStrike"/.test(xml),
    fontFamily: decodeXml(xml.match(/<a:latin typeface="([^"]+)"/)?.[1] ?? 'Calibri'),
  });
  const phType = xml.match(/<p:ph type="([^"]+)"/)?.[1];
  if (phType === 'title' || phType === 'ctrTitle') shape.role = 'title';
  else if (phType === 'body' || phType === 'subTitle') shape.role = 'body';
  const blip = xml.match(/r:embed="(rId\d+)"/);
  if (blip) {
    const target = rels.get(blip[1]);
    const dataUrl = target ? media.get(target.split('/').pop() ?? '') : undefined;
    if (dataUrl) return { ...shape, kind: 'image', imageDataUrl: dataUrl };
  }
  const text = textRuns(xml);
  if (text) {
    if (shape.fill === 'transparent' && shape.kind === 'rect') shape.kind = 'text';
    shape.text = text;
    const sz = xml.match(/sz="(\d+)"/);
    shape.fontSize = sz ? Number(sz[1]) / 100 : 24;
    shape.bold = /b="1"/.test(xml);
    const runColor = xml.match(
      /<a:rPr[^>]*>[\s\S]*?<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"/,
    )?.[1];
    if (runColor) shape.color = `#${runColor.toLowerCase()}`;
    const algn = attr(xml, 'algn');
    shape.align =
      algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'just' ? 'justify' : 'left';
    const anchor = xml.match(/<a:bodyPr[^>]*anchor="([^"]+)"/)?.[1];
    shape.valign = anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';
    const lnSpc = xml.match(/<a:lnSpc><a:spcPct val="(\d+)"/)?.[1];
    if (lnSpc) shape.lineHeight = Number(lnSpc) / 100000;
  }
  return shape;
}

function parseTable(xml: string): SlideShape | null {
  const off = xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
  const ext = xml.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
  if (!off || !ext || !xml.includes('<a:tbl>')) return null;
  const rows = [...xml.matchAll(/<a:tr[^>]*>([\s\S]*?)<\/a:tr>/g)].map((row) =>
    [...row[1].matchAll(/<a:tc>([\s\S]*?)<\/a:tc>/g)].map((cell) => textRuns(cell[1])),
  );
  if (rows.length === 0) return null;
  return makeSlideShape({
    kind: 'table',
    name: 'Table',
    x: Number(off[1]) / EMU_PER_INCH,
    y: Number(off[2]) / EMU_PER_INCH,
    w: Math.max(0.05, Number(ext[1]) / EMU_PER_INCH),
    h: Math.max(0.02, Number(ext[2]) / EMU_PER_INCH),
    table: { rows, headerRow: /firstRow="1"/.test(xml), bandedRows: /bandRow="1"/.test(xml) },
  });
}

function parseChart(xml: string, chartXml: string | undefined): SlideShape | null {
  const off = xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
  const ext = xml.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
  if (!off || !ext || !chartXml) return null;
  const chartType = chartXml.includes('<c:lineChart')
    ? 'line'
    : chartXml.includes('<c:pieChart')
      ? 'pie'
      : 'bar';
  const series = [...chartXml.matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g)].map((m, i) => {
    const name = m[1].match(/<c:tx>[\s\S]*?<c:v>([\s\S]*?)<\/c:v>/)?.[1];
    const values = [
      ...(m[1].match(/<c:val>([\s\S]*?)<\/c:val>/)?.[1] ?? '').matchAll(/<c:v>([\s\S]*?)<\/c:v>/g),
    ].map((v) => Number(v[1]) || 0);
    const color = m[1].match(/<a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
    return {
      name: name ? decodeXml(name) : `Series ${i + 1}`,
      values,
      color: color ? `#${color.toLowerCase()}` : '#2563eb',
    };
  });
  const categories = [
    ...(chartXml.match(/<c:cat>([\s\S]*?)<\/c:cat>/)?.[1] ?? '').matchAll(
      /<c:v>([\s\S]*?)<\/c:v>/g,
    ),
  ].map((v) => decodeXml(v[1]));
  if (series.length === 0) return null;
  return makeSlideShape({
    kind: 'chart',
    name: 'Chart',
    x: Number(off[1]) / EMU_PER_INCH,
    y: Number(off[2]) / EMU_PER_INCH,
    w: Math.max(0.05, Number(ext[1]) / EMU_PER_INCH),
    h: Math.max(0.02, Number(ext[2]) / EMU_PER_INCH),
    chart: { chartType, categories, series },
  });
}

async function readNotes(
  zip: JSZip,
  slidePath: string,
  relsXml: string | undefined,
): Promise<string> {
  const target = relsXml?.match(/Target="([^"]*notesSlides\/[^"]+)"/)?.[1];
  if (!target) return '';
  const clean = target.replace(/^\//, '').replace(/^\.\.\//, '');
  const path = clean.startsWith('ppt/') ? clean : `ppt/${clean}`;
  const xml = await zip.file(path)?.async('string');
  if (!xml) return '';
  for (const m of xml.matchAll(/<p:sp>([\s\S]*?)<\/p:sp>/g)) {
    if (/<p:ph type="body"/.test(m[1])) return textRuns(m[1]).trim();
  }
  void slidePath;
  return '';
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
  const slideIdTags = [...presentation.matchAll(/<p:sldId[^>]*>/g)].map((m) => m[0]);
  const slidePaths = slideIdTags.length
    ? slideIdTags.map(
        (tag) => `ppt/${(relMap.get(attr(tag, 'r:id') ?? '') ?? '').replace(/^\//, '')}`,
      )
    : Object.keys(zip.files)
        .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
        .sort();
  const hiddenSlides = slideIdTags.map((tag) => attr(tag, 'show') === '0');

  const slides: Slide[] = [];
  for (const [index, path] of slidePaths.slice(0, 500).entries()) {
    const xml = await read(path);
    if (!xml) continue;
    const relsXml = await read(`${path.replace('slides/', 'slides/_rels/')}.rels`);
    const rels = new Map<string, string>();
    for (const m of (relsXml ?? '').matchAll(/Id="(rId\d+)"[^>]*Target="([^"]+)"/g)) {
      rels.set(m[1], m[2]);
    }
    const bg = xml.match(/<p:bg>[\s\S]*?<a:srgbClr val="([0-9A-Fa-f]{6})"/);
    const shapes: SlideShape[] = [];
    for (const m of xml.matchAll(/<p:(sp|pic|cxnSp|graphicFrame)>([\s\S]*?)<\/p:\1>/g)) {
      let shape: SlideShape | null = null;
      if (m[1] === 'graphicFrame') {
        shape = parseTable(m[2]);
        if (!shape) {
          const chartId = m[2].match(/<c:chart[^>]*r:id="(rId\d+)"/)?.[1];
          const target = chartId ? rels.get(chartId) : undefined;
          const clean = target?.replace(/^\//, '').replace(/^\.\.\//, '');
          const chartPath = clean ? (clean.startsWith('ppt/') ? clean : `ppt/${clean}`) : undefined;
          shape = parseChart(m[2], chartPath ? await read(chartPath) : undefined);
        }
      } else {
        shape = parseShape(m[2], rels, media);
      }
      if (shape) shapes.push(shape);
    }
    const spids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => Number(m[1])).slice(1);
    parseAnimations(xml, shapes, spids);
    slides.push({
      id: newSlideId(),
      background: bg ? `#${bg[1].toLowerCase()}` : '#ffffff',
      notes: await readNotes(zip, path, relsXml),
      layout: 'title-content',
      hidden: Boolean(hiddenSlides[index]) || /<p:sld[^>]*show="0"/.test(xml),
      transition: parseTransition(xml),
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
    theme: {
      name: 'Imported',
      background: slides[0].background,
      text: '#111111',
      accent: '#2563eb',
      headingFont: 'Calibri',
      bodyFont: 'Calibri',
    },
    footerText: '',
    showSlideNumber: false,
    showFooter: false,
    showDate: false,
    slides,
  };
}

export { escapeXml };
