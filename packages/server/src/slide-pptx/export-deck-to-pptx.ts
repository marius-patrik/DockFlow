import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import {
  chartTypeInfo,
  histogramBins,
  iconSvgDataUrl,
  normaliseLink,
  SMARTART_PALETTE,
  smartArtNodes,
} from '@dockflow/plugin-slide/functions/slide-illustrations';
import { evaluateSheetCells } from '@dockflow/plugin-slide/functions/slide-insert';
import type { SlideDeck, SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { paragraphLines } from '@dockflow/plugin-slide/functions/slide-paragraph';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import { escapeXml } from './escape-xml';
import { hexColor } from './hex-color';
import { isSolidColor } from './is-solid-color';
import { applyMasterTextStyles } from './master-text-styles-xml';
import { SHAPE_NAMES } from './shape-names';
import { timingXml } from './timing-xml';
import { transitionXml } from './transition-xml';

const NUMBER_TYPE: Record<SlideShape['numberStyle'], string> = {
  decimalPeriod: 'arabicPeriod',
  decimalParen: 'arabicParenR',
  decimalParenBoth: 'arabicParenBoth',
  lowerAlphaPeriod: 'alphaLcPeriod',
  upperAlphaPeriod: 'alphaUcPeriod',
  lowerRomanPeriod: 'romanLcPeriod',
  upperRomanPeriod: 'romanUcPeriod',
  lowerAlphaParen: 'alphaLcParenR',
  upperAlphaParen: 'alphaUcParenR',
  lowerRomanParen: 'romanLcParenR',
  upperRomanParen: 'romanUcParenR',
};

const TEXT_VERT: Record<SlideShape['textDirection'], string> = {
  horizontal: 'horz',
  rotate90: 'vert',
  rotate270: 'vert270',
  stacked: 'eaVert',
};

/** Paragraph runs for pptxgenjs: one run per line with list options. */
function paragraphRuns(shape: SlideShape) {
  const lines = paragraphLines(shape);
  return lines.map((line, i) => ({
    text: line.text,
    options: {
      breakLine: i < lines.length - 1,
      indentLevel: line.level,
      hyperlink: shape.hyperlink ? { url: shape.hyperlink } : undefined,
      bullet:
        shape.listType === 'none' || !line.text.trim()
          ? false
          : shape.listType === 'bullet'
            ? {
                // No `type`: pptxgenjs only emits buChar when type is unset.
                characterCode: (shape.bulletChar.codePointAt(0) ?? 0x2022)
                  .toString(16)
                  .toUpperCase()
                  .padStart(4, '0'),
                indent: Math.round(shape.bulletIndentIn * 72),
              }
            : {
                type: 'number' as const,
                // pptxgenjs runtime reads `style`; types say `numberType`.
                style: NUMBER_TYPE[shape.numberStyle],
                numberType: NUMBER_TYPE[shape.numberStyle],
                numberStartAt: shape.numberStart,
                indent: Math.round(shape.bulletIndentIn * 72),
              },
    },
  }));
}

function shapeHyperlink(deck: SlideDeck, shape: SlideShape) {
  const tooltip = shape.screenTip || undefined;
  if (shape.linkKind === 'web' || shape.linkKind === 'email') {
    const verdict = normaliseLink(shape.linkKind, shape.linkTarget);
    return verdict.ok ? { url: verdict.href, tooltip } : undefined;
  }
  if (shape.linkKind === 'slide' || shape.linkKind === 'zoomSlide') {
    const idx = deck.slides.findIndex((entry) => entry.id === shape.linkTarget);
    return idx >= 0 ? { slide: idx + 1, tooltip } : undefined;
  }
  if (shape.linkKind === 'bookmark') {
    const idx = deck.slides.findIndex((entry) => entry.bookmark === shape.linkTarget);
    return idx >= 0 ? { slide: idx + 1, tooltip } : undefined;
  }
  if (shape.linkKind === 'zoomSection') {
    const idx = deck.slides.findIndex((entry) => entry.section === shape.linkTarget);
    return idx >= 0 ? { slide: idx + 1, tooltip } : undefined;
  }
  if (shape.linkKind === 'customShow') {
    const show = deck.customShows.find((entry) => entry.name === shape.linkTarget);
    const idx = show ? deck.slides.findIndex((entry) => entry.id === show.slideIds[0]) : -1;
    return idx >= 0 ? { slide: idx + 1, tooltip } : undefined;
  }
  return shape.hyperlink ? { url: shape.hyperlink, tooltip } : undefined;
}

export async function exportDeckToPptx(
  deck: SlideDeck,
  accountLocale: { locale: string; timeZone: string } = { locale: 'en', timeZone: 'UTC' },
): Promise<Buffer> {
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
        hyperlink: shapeHyperlink(deck, shape),
      };
      const transparency = Math.round((1 - shape.opacity) * 100);
      if (shape.kind === 'image' && shape.imageDataUrl) {
        const cropped =
          shape.cropLeftPct + shape.cropRightPct + shape.cropTopPct + shape.cropBottomPct > 0;
        s.addImage({
          ...base,
          ...(shape.imageDataUrl.startsWith('http')
            ? { path: shape.imageDataUrl }
            : { data: shape.imageDataUrl }),
          transparency,
          ...(cropped
            ? {
                sizing: {
                  type: 'crop',
                  x: (shape.w * shape.cropLeftPct) / 100,
                  y: (shape.h * shape.cropTopPct) / 100,
                  w: shape.w * (1 - (shape.cropLeftPct + shape.cropRightPct) / 100),
                  h: shape.h * (1 - (shape.cropTopPct + shape.cropBottomPct) / 100),
                },
              }
            : {}),
        } as never);
      } else if (shape.kind === 'ink' && shape.inkPoints.length > 1) {
        // Ink/freeform as custGeom path (slice 11, §4).
        s.addShape(
          'custGeom' as never,
          {
            ...base,
            points: [
              ...shape.inkPoints.map((pt) => ({ x: pt.x - shape.x, y: pt.y - shape.y })),
              ...(shape.inkClosed ? [{ close: true }] : []),
            ],
            fill: { type: 'none' },
            line: {
              color: hexColor(shape.lineColor === 'transparent' ? shape.color : shape.lineColor),
              width: shape.inkWidthPt,
              transparency,
              dashType: shape.dash === 'dash' ? 'dash' : shape.dash === 'dot' ? 'sysDot' : 'solid',
            },
          } as never,
        );
      } else if (shape.kind === 'icon' && shape.iconId) {
        s.addImage({
          ...base,
          data: iconSvgDataUrl(shape.iconId, shape.iconColor),
          transparency,
        } as never);
      } else if (shape.kind === 'smartart') {
        // SmartArt as preset shapes + text (no graphic-frame writer).
        for (const [nodeIndex, node] of smartArtNodes(
          shape.smartArtLayout,
          shape.smartArtItems,
        ).entries()) {
          s.addText(node.text, {
            x: shape.x + node.x * shape.w,
            y: shape.y + node.y * shape.h,
            w: node.w * shape.w,
            h: node.h * shape.h,
            shape: (node.geometry === 'ellipse'
              ? 'ellipse'
              : node.geometry === 'chevron'
                ? 'chevron'
                : node.geometry === 'trapezoid'
                  ? 'trapezoid'
                  : 'roundRect') as never,
            fill: {
              color: hexColor(SMARTART_PALETTE[node.accent % SMARTART_PALETTE.length] ?? ''),
            },
            line: { type: 'none' },
            color: 'FFFFFF',
            align: 'center',
            valign: 'middle',
            fontSize: SLIDE_FONT_SIZE.caption,
            objectName: `SmartArtNode:${shape.smartArtLayout}:${nodeIndex}`,
          } as never);
        }
      } else if (
        (shape.kind === 'video' || shape.kind === 'audio') &&
        shape.mediaSource &&
        !shape.mediaSource.includes('player.vimeo.com')
      ) {
        // Media (slice 14, §3.6): embedded/linked/online via addMedia.
        const online = shape.mediaSource.includes('youtube-nocookie.com/embed/');
        s.addMedia({
          ...base,
          type: online ? 'online' : shape.kind,
          ...(online
            ? {
                link: shape.mediaSource.replace(
                  'youtube-nocookie.com/embed/',
                  'youtube.com/watch?v=',
                ),
              }
            : shape.mediaSource.startsWith('data:')
              ? { data: shape.mediaSource }
              : { path: shape.mediaSource }),
          ...(shape.mediaPosterDataUrl ? { cover: shape.mediaPosterDataUrl } : {}),
        } as never);
      } else if (shape.kind === 'video' || shape.kind === 'audio' || shape.kind === 'cameo') {
        s.addText(`${shape.kind === 'audio' ? '♪' : '▶'} ${shape.name || shape.kind}`, {
          ...base,
          shape: 'roundRect' as never,
          fill: { color: '111827' },
          color: 'FFFFFF',
          align: 'center',
          valign: 'middle',
          fontSize: SLIDE_FONT_SIZE.small,
        } as never);
      } else if (shape.kind === 'table' && shape.table) {
        const cellRows = shape.table.embeddedSheet
          ? evaluateSheetCells(shape.table.rows)
          : shape.table.rows;
        const rows = cellRows.map((row, r) =>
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
          {
            ...base,
            colW: shape.table.colWidthsIn.length
              ? shape.table.colWidthsIn
              : shape.w / Math.max(1, shape.table.rows[0]?.length ?? 1),
            ...(shape.table.rowHeightsIn.length ? { rowH: shape.table.rowHeightsIn } : {}),
          } as never,
        );
      } else if (shape.kind === 'chart' && shape.chart) {
        const info = chartTypeInfo(shape.chart.chartType);
        const bins =
          shape.chart.chartType === 'histogram'
            ? histogramBins(shape.chart.series.flatMap((series) => series.values))
            : null;
        const data = bins
          ? [
              {
                name: 'Count',
                labels: bins.map((bin) => bin.label),
                values: bins.map((bin) => bin.count),
              },
            ]
          : shape.chart.series.map((series) => ({
              name: series.name,
              labels: shape.chart?.categories ?? [],
              values: series.values,
            }));
        s.addChart(info.pptxType as never, data, {
          ...base,
          barDir:
            shape.chart.chartType === 'bar' || shape.chart.chartType === 'funnel' ? 'bar' : 'col',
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
              dashType:
                shape.dash === 'dash'
                  ? 'dash'
                  : shape.dash === 'dot'
                    ? 'sysDot'
                    : shape.dash === 'dashDot'
                      ? 'dashDot'
                      : shape.dash === 'longDash'
                        ? 'lgDash'
                        : shape.dash === 'roundDot'
                          ? 'dot'
                          : 'solid',
              transparency,
            }
          : shape.kind === 'line'
            ? { color: hexColor(shape.color), width: shape.lineWidth, transparency }
            : { type: 'none' };
        const fill =
          shape.kind === 'line' || shape.fillType === 'none' || !isSolidColor(shape.fill)
            ? { type: 'none' }
            : { color: hexColor(shape.fill), transparency };
        const shapeName = shape.geometry || SHAPE_NAMES[shape.kind] || 'rect';
        if (shape.text || shape.kind === 'text') {
          s.addText(
            paragraphRuns(shape) as never,
            {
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
              highlight: shape.highlight !== 'transparent' ? hexColor(shape.highlight) : undefined,
              shadow: shape.textShadow
                ? { type: 'outer', blur: 4, offset: 2, angle: 45, color: '000000', opacity: 0.45 }
                : undefined,
              glow: shape.textGlow
                ? { size: 8, color: hexColor(shape.color), opacity: 0.6 }
                : undefined,
              outline: shape.textOutline ? { color: hexColor(shape.color), size: 0.75 } : undefined,
              color: hexColor(shape.color),
              align: shape.align === 'distributed' ? 'justify' : shape.align,
              valign: shape.valign,
              lineSpacingMultiple:
                shape.lineSpacingMode === 'multiple' ? shape.lineHeight : undefined,
              lineSpacing: shape.lineSpacingMode === 'multiple' ? undefined : shape.lineSpacingPt,
              paraSpaceBefore: shape.spaceBeforePt || undefined,
              paraSpaceAfter: shape.spaceAfterPt || undefined,
              fit: shape.autoFit,
              vert: TEXT_VERT[shape.textDirection],
              rtlMode: shape.rtl || undefined,
              wrap: shape.wordWrap,
              margin: [
                shape.marginTopIn * 72,
                shape.marginRightIn * 72,
                shape.marginBottomIn * 72,
                shape.marginLeftIn * 72,
              ],
              transparency,
            } as never,
          );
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
        fontSize: SLIDE_FONT_SIZE.footnote,
        color: hexColor(deck.theme.text),
      });
    }
    if (deck.showDate) {
      s.addText(
        new Date().toLocaleDateString(accountLocale.locale, { timeZone: accountLocale.timeZone }),
        {
          x: deck.widthIn / 2,
          y: deck.heightIn - 0.45,
          w: deck.widthIn / 2 - 1,
          h: 0.3,
          fontSize: SLIDE_FONT_SIZE.footnote,
          align: 'right',
          color: hexColor(deck.theme.text),
        },
      );
    }
    if (deck.showSlideNumber) {
      s.slideNumber = {
        x: deck.widthIn - 0.9,
        y: deck.heightIn - 0.45,
        w: 0.5,
        h: 0.3,
        fontSize: SLIDE_FONT_SIZE.footnote,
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
  const needsParagraphInjection = (shape: SlideShape) =>
    shape.columns > 1 ||
    shape.align === 'distributed' ||
    shape.tabStops.length > 0 ||
    shape.indentLeftIn !== 0 ||
    shape.indentFirstLineIn !== 0 ||
    shape.bulletColor !== '' ||
    shape.bulletSizePct !== 100 ||
    shape.keepLinesTogether ||
    shape.keepWithNext ||
    !shape.widowControl;
  const needsDrawingInjection = (shape: SlideShape) =>
    shape.fillType === 'gradient' ||
    shape.arrowStart !== 'none' ||
    shape.arrowEnd !== 'none' ||
    shape.lineCap !== 'flat' ||
    shape.lineJoin !== 'miter' ||
    shape.shapeShadow ||
    shape.shapeReflection ||
    shape.shapeGlow ||
    shape.shapeSoftEdges ||
    shape.shapeBevel ||
    shape.shapeRotation3d !== 0 ||
    shape.shapeRotation3dY !== 0;
  const activeMaster =
    deck.masters.find((master) => master.id === deck.activeMasterId) ?? deck.masters[0];
  const needsInjection =
    coreProps.length > 0 ||
    activeMaster !== undefined ||
    deck.slides.some(
      (slide) =>
        transitionXml(slide.transition) !== '' ||
        slide.shapes.some(
          (shape) =>
            shape.animation.effect !== 'none' ||
            shape.animations.length > 0 ||
            shape.hidden ||
            shape.altText ||
            needsParagraphInjection(shape) ||
            needsDrawingInjection(shape),
        ),
    );
  if (!needsInjection) return out;
  const zip = await JSZip.loadAsync(out);
  if (activeMaster) {
    // Master title/body level styles incl. bullet/numbering (§12): the
    // generated master part carries pptxgenjs defaults until rewritten.
    const masterFile = zip.file('ppt/slideMasters/slideMaster1.xml');
    if (masterFile) {
      zip.file(
        'ppt/slideMasters/slideMaster1.xml',
        applyMasterTextStyles(await masterFile.async('string'), activeMaster),
      );
    }
  }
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
    // Paragraph XML pptxgenjs cannot express: columns, distributed
    // alignment, tab stops, indents, bullet colour/size, keep flags.
    const spShapes = slide.shapes.filter(
      (shape) => shape.kind !== 'image' && shape.kind !== 'table' && shape.kind !== 'chart',
    );
    let spCursor = 0;
    xml = xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (block) => {
      const shape = spShapes[spCursor++];
      if (!shape || (!needsParagraphInjection(shape) && !needsDrawingInjection(shape)))
        return block;
      let next = block;
      if (shape.columns > 1) {
        next = next.replace(
          /<a:bodyPr([^>]*)>/,
          `<a:bodyPr$1 numCol="${shape.columns}" spcCol="${Math.round(shape.columnSpacingIn * 914400)}">`,
        );
      }
      const tabLst = shape.tabStops.length
        ? `<a:tabLst>${shape.tabStops
            .map(
              (stop) =>
                `<a:tab pos="${Math.round(stop.posIn * 914400)}" algn="${stop.align === 'center' ? 'ctr' : stop.align === 'right' ? 'r' : stop.align === 'decimal' ? 'dec' : 'l'}"/>`,
            )
            .join('')}</a:tabLst>`
        : '';
      const buClr = shape.bulletColor
        ? `<a:buClr><a:srgbClr val="${hexColor(shape.bulletColor)}"/></a:buClr>`
        : '';
      next = next.replace(/<a:pPr([^>]*)>/g, (_tag, attrs: string) => {
        let a = attrs;
        if (shape.align === 'distributed') a = a.replace(/algn="[^"]*"/, 'algn="dist"');
        if (shape.indentLeftIn !== 0 && !a.includes('marL='))
          a += ` marL="${Math.round(shape.indentLeftIn * 914400)}"`;
        if (shape.indentFirstLineIn !== 0 && !a.includes('indent='))
          a += ` indent="${Math.round(shape.indentFirstLineIn * 914400)}"`;
        return `<a:pPr${a}>`;
      });
      if (tabLst) next = next.replace(/<\/a:pPr>/g, `${tabLst}</a:pPr>`);
      if (shape.bulletSizePct !== 100) {
        const buSz = `<a:buSzPct val="${Math.round(shape.bulletSizePct * 1000)}"/>`;
        next = /<a:buSzPct val="\d+"\/>/.test(next)
          ? next.replace(/<a:buSzPct val="\d+"\/>/g, buSz)
          : next.replace(/(<a:bu(?:Char|AutoNum)[^>]*\/>)/g, `${buSz}$1`);
      }
      if (buClr) {
        next = next.replace(/(<a:buSzPct[^>]*\/>|<a:bu(?:Char|AutoNum)[^>]*\/>)/g, `${buClr}$1`);
      }
      // Drawing XML pptxgenjs cannot express: gradient fill, line
      // cap/join/arrowheads, shape effects, 3-D scene rotation.
      if (needsDrawingInjection(shape)) {
        if (shape.fillType === 'gradient') {
          const grad =
            `<a:gradFill rotWithShape="1"><a:gsLst>` +
            `<a:gs pos="0"><a:srgbClr val="${hexColor(shape.gradientFrom)}"/></a:gs>` +
            `<a:gs pos="100000"><a:srgbClr val="${hexColor(shape.gradientTo)}"/></a:gs>` +
            `</a:gsLst><a:lin ang="${Math.round(shape.gradientAngle * 60000)}" scaled="1"/></a:gradFill>`;
          next = /<a:solidFill>[\s\S]*?<\/a:solidFill>/.test(next)
            ? next.replace(/<a:solidFill>[\s\S]*?<\/a:solidFill>/, grad)
            : next.replace('</a:prstGeom>', `</a:prstGeom>${grad}`);
        }
        next = next.replace(/<a:ln([^>]*)>/, (_tag, attrs: string) => {
          let a = attrs;
          if (shape.lineCap !== 'flat' && !a.includes('cap='))
            a += ` cap="${shape.lineCap === 'round' ? 'rnd' : 'sq'}"`;
          return `<a:ln${a}>`;
        });
        const join =
          shape.lineJoin === 'round'
            ? '<a:round/>'
            : shape.lineJoin === 'bevel'
              ? '<a:bevel/>'
              : '';
        const arrows =
          (shape.arrowStart !== 'none' ? `<a:headEnd type="${shape.arrowStart}"/>` : '') +
          (shape.arrowEnd !== 'none' ? `<a:tailEnd type="${shape.arrowEnd}"/>` : '');
        if (join || arrows) next = next.replace('</a:ln>', `${join}${arrows}</a:ln>`);
        const effects =
          (shape.shapeShadow
            ? '<a:outerShdw blurRad="50800" dist="38100" dir="2700000"><a:srgbClr val="000000"><a:alpha val="45000"/></a:srgbClr></a:outerShdw>'
            : '') +
          (shape.shapeGlow
            ? `<a:glow rad="114300"><a:srgbClr val="${hexColor(shape.fill === 'transparent' ? shape.color : shape.fill)}"/></a:glow>`
            : '') +
          (shape.shapeReflection
            ? '<a:reflection blurRad="6350" stA="50000" endA="300" endPos="90000" dist="0" dir="5400000" fadeDir="5400000"/>'
            : '') +
          (shape.shapeSoftEdges ? '<a:softEdge rad="38100"/>' : '');
        if (effects)
          next = next.replace('</p:spPr>', `<a:effectLst>${effects}</a:effectLst></p:spPr>`);
        if (shape.shapeBevel || shape.shapeRotation3d || shape.shapeRotation3dY) {
          const scene =
            `<a:scene3d><a:camera prst="perspectiveFront" rotLat="${Math.round(shape.shapeRotation3d * 60000)}" rotLon="${Math.round(shape.shapeRotation3dY * 60000)}"/>` +
            '<a:lightRig rig="threePt" dir="t"/></a:scene3d>' +
            (shape.shapeBevel
              ? '<a:sp3d><a:bevelT w="63500" h="63500" prst="circle"/></a:sp3d>'
              : '');
          next = next.replace('</p:spPr>', `${scene}</p:spPr>`);
        }
      }
      return next;
    });
    const injection = transitionXml(slide.transition) + timingXml(slide, spids);
    if (injection) {
      if (injection.includes('mc:AlternateContent') && !xml.includes('xmlns:mc=')) {
        xml = xml.replace(
          /<p:sld([^>]*)>/,
          '<p:sld$1 xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">',
        );
      }
      xml = xml.replace('</p:sld>', `${injection}</p:sld>`);
    }
    zip.file(path, xml);
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

// --- Import: PresentationML parse -------------------------------------------
