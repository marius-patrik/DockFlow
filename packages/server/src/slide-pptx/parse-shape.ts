import { SLIDE_ICONS } from '@dockflow/plugin-slide/functions/slide-illustrations';
import { makeSlideShape, type SlideShape } from '@dockflow/plugin-slide/functions/slide-model';
import { decodeXml } from './decode-xml';
import { EMU_PER_INCH } from './emu-per-inch';
import { textRuns } from './text-runs';
import { xmlAttr } from './xml-attr';

export function parseShape(
  xml: string,
  rels: Map<string, string>,
  media: Map<string, string>,
): SlideShape | null {
  const off = xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"/);
  const ext = xml.match(/<a:ext cx="(\d+)" cy="(\d+)"/);
  if (!off || !ext) return null;
  const prst = xmlAttr(xml, 'prst');
  const custPath = xml.match(
    /<a:custGeom>[\s\S]*?<a:path w="(\d+)" h="(\d+)">([\s\S]*?)<\/a:path>/,
  );
  const kind = custPath
    ? 'ink'
    : prst === 'ellipse'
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
  const lineColor = lineBlock?.[2]?.match(/<a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
  const alpha = xml.match(/<a:alpha val="(\d+)"/)?.[1];
  const cNvPr = xml.match(/<p:cNvPr[^>]*>/)?.[0] ?? '';
  const hlinkId = xml.match(/<a:hlinkClick r:id="(rId\d+)"/)?.[1];
  const shape = makeSlideShape({
    kind: kind as SlideShape['kind'],
    x: Number(off[1]) / EMU_PER_INCH,
    y: Number(off[2]) / EMU_PER_INCH,
    w: Math.max(0.05, Number(ext[1]) / EMU_PER_INCH),
    h: Math.max(0.02, Number(ext[2]) / EMU_PER_INCH),
    rotation: Number(xmlAttr(xml, 'rot') ?? 0) / 60000,
    flipH: xmlAttr(xml, 'flipH') === '1',
    flipV: xmlAttr(xml, 'flipV') === '1',
    name: decodeXml(xmlAttr(cNvPr, 'name') ?? ''),
    altText: decodeXml(xmlAttr(cNvPr, 'descr') ?? ''),
    hidden: xmlAttr(cNvPr, 'hidden') === '1',
    fill: fillMatch ? `#${fillMatch[1]!.toLowerCase()}` : 'transparent',
    lineColor: lineColor ? `#${lineColor.toLowerCase()}` : 'transparent',
    lineWidth: lineBlock ? Number(xmlAttr(lineBlock[1] ?? '', 'w') ?? 12700) / 12700 : 1.5,
    dash: /prstDash val="dashDot"/.test(xml)
      ? 'dashDot'
      : /prstDash val="lgDash"/.test(xml)
        ? 'longDash'
        : /prstDash val="dot"/.test(xml)
          ? 'roundDot'
          : /prstDash val="dash"/.test(xml)
            ? 'dash'
            : /prstDash val="sysDot"/.test(xml)
              ? 'dot'
              : 'solid',
    geometry: custPath ? '' : (prst ?? ''),
    inkClosed: custPath ? /<a:close\/>/.test(custPath[3] ?? '') : false,
    inkWidthPt: lineBlock ? Number(xmlAttr(lineBlock[1] ?? '', 'w') ?? 28575) / 12700 : 2.25,
    inkPoints: custPath
      ? [...custPath[3]!.matchAll(/<a:pt x="(-?\d+)" y="(-?\d+)"/g)].map((m, i) => ({
          x:
            Number(off[1]) / EMU_PER_INCH +
            (Number(m[1]) / Math.max(1, Number(custPath[1]))) * (Number(ext[1]) / EMU_PER_INCH),
          y:
            Number(off[2]) / EMU_PER_INCH +
            (Number(m[2]) / Math.max(1, Number(custPath[2]))) * (Number(ext[2]) / EMU_PER_INCH),
          pressure: 0.5,
          tiltX: 0,
          tiltY: 0,
          t: i * 16,
        }))
      : [],
    fillType: /<a:gradFill/.test(xml) ? 'gradient' : /<a:noFill\/>/.test(xml) ? 'none' : 'solid',
    gradientFrom: (() => {
      const c = xml.match(
        /<a:gradFill[\s\S]*?<a:gs pos="0"><a:srgbClr val="([0-9A-Fa-f]{6})"/,
      )?.[1];
      return c ? `#${c.toLowerCase()}` : '#2563eb';
    })(),
    gradientTo: (() => {
      const c = xml.match(
        /<a:gradFill[\s\S]*?<a:gs pos="100000"><a:srgbClr val="([0-9A-Fa-f]{6})"/,
      )?.[1];
      return c ? `#${c.toLowerCase()}` : '#93c5fd';
    })(),
    gradientAngle: (() => {
      const a = xml.match(/<a:lin ang="(\d+)"/)?.[1];
      return a ? Math.round(Number(a) / 60000) % 360 : 90;
    })(),
    lineCap: /<a:ln[^>]*cap="rnd"/.test(xml)
      ? 'round'
      : /<a:ln[^>]*cap="sq"/.test(xml)
        ? 'square'
        : 'flat',
    lineJoin: /<a:ln[\s\S]*?<a:round\/>/.test(xml)
      ? 'round'
      : /<a:ln[\s\S]*?<a:bevel\/>/.test(xml)
        ? 'bevel'
        : 'miter',
    arrowStart: (xml.match(/<a:headEnd type="(\w+)"/)?.[1] ?? 'none') as SlideShape['arrowStart'],
    arrowEnd: (xml.match(/<a:tailEnd type="(\w+)"/)?.[1] ?? 'none') as SlideShape['arrowEnd'],
    shapeShadow: /<a:effectLst>[\s\S]*?<a:outerShdw/.test(xml),
    shapeReflection: /<a:effectLst>[\s\S]*?<a:reflection/.test(xml),
    shapeGlow: /<a:effectLst>[\s\S]*?<a:glow/.test(xml),
    shapeSoftEdges: /<a:softEdge/.test(xml),
    shapeBevel: /<a:bevelT/.test(xml),
    shapeRotation3d: (() => {
      const v = xml.match(/rotLat="(-?\d+)"/)?.[1];
      return v ? Math.round(Number(v) / 60000) : 0;
    })(),
    shapeRotation3dY: (() => {
      const v = xml.match(/rotLon="(-?\d+)"/)?.[1];
      return v ? Math.round(Number(v) / 60000) : 0;
    })(),
    opacity: alpha ? Number(alpha) / 100000 : 1,
    hyperlink: hlinkId ? (rels.get(hlinkId) ?? '') : '',
    linkKind:
      hlinkId && rels.get(hlinkId)?.startsWith('mailto:')
        ? 'email'
        : hlinkId && rels.get(hlinkId)
          ? 'web'
          : 'none',
    linkTarget: hlinkId ? (rels.get(hlinkId) ?? '').replace(/^mailto:/, '') : '',
    screenTip: decodeXml(xml.match(/<a:hlinkClick[^>]*tooltip="([^"]*)"/)?.[1] ?? ''),
    italic: /i="1"/.test(xml),
    underline: /u="sng"/.test(xml),
    strike: /strike="sngStrike"/.test(xml),
    fontFamily: decodeXml(xml.match(/<a:latin typeface="([^"]+)"/)?.[1] ?? 'Calibri'),
    baseline: (() => {
      const b = Number(xml.match(/\bbaseline="(-?\d+)"/)?.[1] ?? 0);
      return b > 0 ? 'super' : b < 0 ? 'sub' : 'none';
    })() as 'none' | 'super' | 'sub',
    charSpacingPt: Number(xml.match(/\bspc="(-?\d+)"/)?.[1] ?? 0) / 100,
    caps: (xml.match(/\bcap="(all|small)"/)?.[1] ?? 'none') as 'none' | 'small' | 'all',
    highlight: (() => {
      const hl = xml.match(/<a:highlight><a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
      return hl ? `#${hl.toLowerCase()}` : 'transparent';
    })(),
    textShadow: /<a:outerShdw/.test(xml),
    textGlow: /<a:glow/.test(xml),
    textReflection: /<a:reflection/.test(xml),
  });
  const phType = xml.match(/<p:ph type="([^"]+)"/)?.[1];
  if (phType === 'title' || phType === 'ctrTitle') shape.role = 'title';
  else if (phType === 'body' || phType === 'subTitle') shape.role = 'body';
  const blip = xml.match(/r:embed="(rId\d+)"/);
  if (blip) {
    const target = rels.get(blip[1] ?? '');
    const dataUrl = target ? media.get(target.split('/').pop() ?? '') : undefined;
    if (dataUrl) {
      const srcRect = xml.match(/<a:srcRect([^>]*)\/>/)?.[1] ?? '';
      const pct = (attr: string) =>
        Math.min(
          90,
          Math.max(0, Number(srcRect.match(new RegExp(`${attr}="(-?\\d+)"`))?.[1] ?? 0) / 1000),
        );
      const iconMatch = shape.name.startsWith('Icon: ')
        ? SLIDE_ICONS.find((entry) => entry.title === shape.name.slice(6))
        : undefined;
      if (iconMatch) {
        return { ...shape, kind: 'icon', iconId: iconMatch.id, imageDataUrl: undefined };
      }
      return {
        ...shape,
        kind: 'image',
        imageDataUrl: dataUrl,
        cropLeftPct: pct('l'),
        cropRightPct: pct('r'),
        cropTopPct: pct('t'),
        cropBottomPct: pct('b'),
      };
    }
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
    const algn = xmlAttr(xml, 'algn');
    shape.align =
      algn === 'ctr'
        ? 'center'
        : algn === 'r'
          ? 'right'
          : algn === 'just'
            ? 'justify'
            : algn === 'dist'
              ? 'distributed'
              : 'left';
    const bodyPr = xml.match(/<a:bodyPr([^>]*)>/)?.[1] ?? '';
    const anchor = xmlAttr(bodyPr, 'anchor');
    shape.valign = anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';
    const lnSpc = xml.match(/<a:lnSpc><a:spcPct val="(\d+)"/)?.[1];
    if (lnSpc) shape.lineHeight = Number(lnSpc) / 100000;
    const lnSpcPts = xml.match(/<a:lnSpc><a:spcPts val="(\d+)"/)?.[1];
    if (lnSpcPts) {
      shape.lineSpacingMode = 'exact';
      shape.lineSpacingPt = Number(lnSpcPts) / 100;
    }
    // Paragraph format (slice 7, §2.4).
    const paragraphs = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((m) => m[1]);
    shape.listLevels = paragraphs.map((p) =>
      Math.min(8, Math.max(0, Number(p!.match(/<a:pPr[^>]*\blvl="(\d+)"/)?.[1] ?? 0))),
    );
    const buChar = xml.match(/<a:buChar char="([^"]*)"/)?.[1];
    const buAutoNum = xml.match(/<a:buAutoNum type="([^"]+)"(?: startAt="(\d+)")?/);
    if (buAutoNum) {
      shape.listType = 'number';
      const styleByType: Record<string, SlideShape['numberStyle']> = {
        arabicPeriod: 'decimalPeriod',
        arabicParenR: 'decimalParen',
        arabicParenBoth: 'decimalParenBoth',
        alphaLcPeriod: 'lowerAlphaPeriod',
        alphaUcPeriod: 'upperAlphaPeriod',
        romanLcPeriod: 'lowerRomanPeriod',
        romanUcPeriod: 'upperRomanPeriod',
        alphaLcParenR: 'lowerAlphaParen',
        alphaUcParenR: 'upperAlphaParen',
        romanLcParenR: 'lowerRomanParen',
        romanUcParenR: 'upperRomanParen',
      };
      shape.numberStyle = styleByType[buAutoNum[1] ?? ''] ?? 'decimalPeriod';
      if (buAutoNum[2]) shape.numberStart = Number(buAutoNum[2]);
    } else if (buChar && !/<a:buNone\/>/.test(xml)) {
      shape.listType = 'bullet';
      shape.bulletChar = decodeXml(buChar) || '•';
    }
    const buClr = xml.match(/<a:buClr><a:srgbClr val="([0-9A-Fa-f]{6})"/)?.[1];
    if (buClr) shape.bulletColor = `#${buClr.toLowerCase()}`;
    const buSz = xml.match(/<a:buSzPct val="(\d+)"/)?.[1];
    if (buSz) shape.bulletSizePct = Number(buSz) / 1000;
    const spcBef = xml.match(/<a:spcBef><a:spcPts val="(\d+)"/)?.[1];
    if (spcBef) shape.spaceBeforePt = Number(spcBef) / 100;
    const spcAft = xml.match(/<a:spcAft><a:spcPts val="(\d+)"/)?.[1];
    if (spcAft) shape.spaceAfterPt = Number(spcAft) / 100;
    const marL = xml.match(/<a:pPr[^>]*\bmarL="(-?\d+)"/)?.[1];
    if (marL) shape.indentLeftIn = Number(marL) / EMU_PER_INCH;
    const indent = xml.match(/<a:pPr[^>]*\bindent="(-?\d+)"/)?.[1];
    if (indent) shape.indentFirstLineIn = Number(indent) / EMU_PER_INCH;
    shape.tabStops = [...xml.matchAll(/<a:tab pos="(\d+)"(?: algn="([^"]+)")?\/>/g)].map((m) => ({
      posIn: Number(m[1]) / EMU_PER_INCH,
      align: (m[2] === 'ctr'
        ? 'center'
        : m[2] === 'r'
          ? 'right'
          : m[2] === 'dec'
            ? 'decimal'
            : 'left') as 'left' | 'center' | 'right' | 'decimal',
      leader: 'none' as const,
    }));
    const numCol = xmlAttr(bodyPr, 'numCol');
    if (numCol) shape.columns = Math.min(8, Math.max(1, Number(numCol)));
    const spcCol = xmlAttr(bodyPr, 'spcCol');
    if (spcCol) shape.columnSpacingIn = Number(spcCol) / EMU_PER_INCH;
    const vert = xmlAttr(bodyPr, 'vert');
    shape.textDirection =
      vert === 'vert'
        ? 'rotate90'
        : vert === 'vert270'
          ? 'rotate270'
          : vert === 'eaVert' || vert === 'wordArtVert'
            ? 'stacked'
            : 'horizontal';
    shape.rtl = xmlAttr(bodyPr, 'rtl') === '1';
    shape.wordWrap = xmlAttr(bodyPr, 'wrap') !== 'none';
    shape.autoFit = /<a:normAutofit/.test(xml)
      ? 'shrink'
      : /<a:spAutoFit/.test(xml)
        ? 'resize'
        : 'none';
    const margin = (name: string, fallback: number) => {
      const v = xmlAttr(bodyPr, name);
      return v ? Number(v) / EMU_PER_INCH : fallback;
    };
    shape.marginLeftIn = margin('lIns', shape.marginLeftIn);
    shape.marginRightIn = margin('rIns', shape.marginRightIn);
    shape.marginTopIn = margin('tIns', shape.marginTopIn);
    shape.marginBottomIn = margin('bIns', shape.marginBottomIn);
  }
  return shape;
}
