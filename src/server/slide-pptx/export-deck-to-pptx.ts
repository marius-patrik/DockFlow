import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import type { SlideDeck } from '../../lib/slide-model';
import { escapeXml } from './escape-xml';
import { hexColor } from './hex-color';
import { isSolidColor } from './is-solid-color';
import { SHAPE_NAMES } from './shape-names';
import { timingXml } from './timing-xml';
import { transitionXml } from './transition-xml';

export async function exportDeckToPptx(deck: SlideDeck): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'DOCKFLOW', width: deck.widthIn, height: deck.heightIn });
  pptx.layout = 'DOCKFLOW';
  pptx.title = deck.title;
  if (deck.properties.author) pptx.author = deck.properties.author;
  if (deck.properties.company) pptx.company = deck.properties.company;
  if (deck.properties.subject) pptx.subject = deck.properties.subject;
  pptx.theme = { headFontFace: deck.theme.headingFont, bodyFontFace: deck.theme.bodyFont };
  for (const [slideIndex, slide] of deck.slides.entries()) {
    const s = pptx.addSlide();
    if (slide.hidden) s.hidden = true;
    if (isSolidColor(slide.background)) s.background = { color: hexColor(slide.background) };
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
              color: hexColor(shape.table?.headerRow && r === 0 ? '#ffffff' : shape.color),
              fill: {
                color: hexColor(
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
          chartColors: shape.chart.series.map((series) => hexColor(series.color)),
          showLegend: shape.chart.series.length > 1,
          showTitle: Boolean(shape.text),
          title: shape.text || undefined,
        } as never);
      } else {
        const line = isSolidColor(shape.lineColor)
          ? {
              color: hexColor(shape.lineColor),
              width: shape.lineWidth,
              dashType: shape.dash === 'dash' ? 'dash' : shape.dash === 'dot' ? 'sysDot' : 'solid',
              transparency,
            }
          : shape.kind === 'line'
            ? { color: hexColor(shape.color), width: shape.lineWidth, transparency }
            : { type: 'none' };
        const fill =
          shape.kind === 'line' || !isSolidColor(shape.fill)
            ? { type: 'none' }
            : { color: hexColor(shape.fill), transparency };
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
            superscript: shape.baseline === 'super' || undefined,
            subscript: shape.baseline === 'sub' || undefined,
            charSpacing: shape.charSpacingPt || undefined,
            highlight:
              shape.highlight !== 'transparent' ? hexColor(shape.highlight) : undefined,
            shadow: shape.textShadow
              ? { type: 'outer', blur: 4, offset: 2, angle: 45, color: '000000', opacity: 0.45 }
              : undefined,
            glow: shape.textGlow
              ? { size: 8, color: hexColor(shape.color), opacity: 0.6 }
              : undefined,
            outline: shape.textOutline
              ? { color: hexColor(shape.color), size: 0.75 }
              : undefined,
            color: hexColor(shape.color),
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
        color: hexColor(deck.theme.text),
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
        color: hexColor(deck.theme.text),
      });
    }
    if (deck.showSlideNumber) {
      s.slideNumber = {
        x: deck.widthIn - 0.9,
        y: deck.heightIn - 0.45,
        w: 0.5,
        h: 0.3,
        fontSize: 12,
        color: hexColor(deck.theme.text),
      };
    }
    void slideIndex;
    if (slide.notes) s.addNotes(slide.notes);
  }
  const out = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;

  // Inject transitions + entrance animations (PptxGenJS has no API for them).
  const coreProps: Array<[string, string]> = [
    ['cp:keywords', deck.properties.keywords],
    ['dc:description', deck.properties.comments],
    ['cp:category', deck.properties.category],
    ['cp:contentStatus', deck.properties.status],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  const needsInjection =
    coreProps.length > 0 ||
    deck.slides.some(
    (slide) =>
      transitionXml(slide.transition) !== '' ||
      slide.shapes.some(
        (shape) => shape.animation.effect !== 'none' || shape.hidden || shape.altText,
      ),
  );
  if (!needsInjection) return out;
  const zip = await JSZip.loadAsync(out);
  if (coreProps.length > 0) {
    const coreFile = zip.file('docProps/core.xml');
    if (coreFile) {
      let core = await coreFile.async('string');
      for (const [tag, value] of coreProps) {
        const element = `<${tag}>${escapeXml(value)}</${tag}>`;
        const existing = new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`);
        core = existing.test(core)
          ? core.replace(existing, element)
          : core.replace('</cp:coreProperties>', `${element}</cp:coreProperties>`);
      }
      zip.file('docProps/core.xml', core);
    }
  }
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
