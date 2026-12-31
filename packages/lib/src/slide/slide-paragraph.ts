import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { smartArtLayout } from '@dockflow/lib/slide/slide-illustrations';
import type { SlideShape } from '@dockflow/lib/slide/slide-model';

/** Slide §2.4 Paragraph engine (slice 7): pure paragraph/list formatting
 * shared by the panel, server procedures (auto-MCP) and PPTX conversion.
 * The model is one paragraph format per shape; each text line is a
 * paragraph carrying its own list level. */

export const BULLET_GALLERY = [
  { id: 'bullet', label: 'Bullets', char: '•' },
  { id: 'hollow', label: 'Hollow round bullets', char: '○' },
  { id: 'square', label: 'Square bullets', char: '■' },
  { id: 'hollow-square', label: 'Hollow square bullets', char: '□' },
  { id: 'diamond', label: 'Diamond bullets', char: '◆' },
  { id: 'arrow', label: 'Arrow bullets', char: '➢' },
  { id: 'check', label: 'Checkmark bullets', char: '✓' },
  { id: 'dash', label: 'Dash bullets', char: '–' },
  { id: 'star', label: 'Star bullets', char: '★' },
  { id: 'plus', label: 'Plus bullets', char: '+' },
] as const;

export type NumberStyle = SlideShape['numberStyle'];

export const NUMBER_STYLES: { id: NumberStyle; label: string; sample: string }[] = [
  { id: 'decimalPeriod', label: '1. 2. 3.', sample: '1.' },
  { id: 'decimalParen', label: '1) 2) 3)', sample: '1)' },
  { id: 'decimalParenBoth', label: '(1) (2) (3)', sample: '(1)' },
  { id: 'lowerAlphaPeriod', label: 'a. b. c.', sample: 'a.' },
  { id: 'upperAlphaPeriod', label: 'A. B. C.', sample: 'A.' },
  { id: 'lowerRomanPeriod', label: 'i. ii. iii.', sample: 'i.' },
  { id: 'upperRomanPeriod', label: 'I. II. III.', sample: 'I.' },
  { id: 'lowerAlphaParen', label: 'a) b) c)', sample: 'a)' },
  { id: 'upperAlphaParen', label: 'A) B) C)', sample: 'A)' },
  { id: 'lowerRomanParen', label: 'i) ii) iii)', sample: 'i)' },
  { id: 'upperRomanParen', label: 'I) II) III)', sample: 'I)' },
];

export const ROMAN: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRoman(n: number): string {
  if (n <= 0) return String(n);
  let rest = n;
  let out = '';
  for (const [value, glyph] of ROMAN) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}

export function toAlpha(n: number): string {
  if (n <= 0) return String(n);
  let rest = n;
  let out = '';
  while (rest > 0) {
    rest -= 1;
    out = String.fromCharCode(97 + (rest % 26)) + out;
    rest = Math.floor(rest / 26);
  }
  return out;
}

/** Marker text for the n-th item (n is the absolute number, start included). */
export function formatListNumber(n: number, style: NumberStyle, customFormat = ''): string {
  const core = style.startsWith('lowerAlpha')
    ? toAlpha(n)
    : style.startsWith('upperAlpha')
      ? toAlpha(n).toUpperCase()
      : style.startsWith('lowerRoman')
        ? toRoman(n).toLowerCase()
        : style.startsWith('upperRoman')
          ? toRoman(n)
          : String(n);
  if (customFormat.includes('%1')) return customFormat.replaceAll('%1', core);
  if (style === 'decimalParenBoth') return `(${core})`;
  return style.endsWith('Paren') ? `${core})` : `${core}.`;
}

export interface ParagraphLine {
  index: number;
  text: string;
  level: number;
  /** Bullet char / number marker; empty when no list or blank line. */
  marker: string;
}

export function lineLevel(shape: SlideShape, index: number): number {
  return Math.min(8, Math.max(0, shape.listLevels[index] ?? 0));
}

/** Lines with levels and computed markers. Numbering counters run per
 * level; a shallower line resets deeper counters (PowerPoint behaviour).
 * Blank lines carry no marker and do not advance numbering. */
export function paragraphLines(shape: SlideShape): ParagraphLine[] {
  const counters = new Array<number>(9).fill(0);
  return shape.text.split('\n').map((text, index) => {
    const level = lineLevel(shape, index);
    let marker = '';
    if (text.trim() && shape.listType === 'bullet') {
      marker = shape.bulletChar || '•';
    } else if (text.trim() && shape.listType === 'number') {
      counters[level] = (counters[level] ?? 0) + 1;
      for (let deeper = level + 1; deeper < counters.length; deeper++) counters[deeper] = 0;
      const n = shape.numberStart + (counters[level] ?? 0) - 1;
      marker = formatListNumber(n, shape.numberStyle, shape.numberFormat);
    }
    return { index, text, level, marker };
  });
}

/** Promote (delta -1) or demote (delta +1) the given lines, clamped 0-8. */
export function shiftListLevels(shape: SlideShape, lineIndexes: number[], delta: 1 | -1): number[] {
  const count = shape.text.split('\n').length;
  const levels = Array.from({ length: count }, (_, i) => lineLevel(shape, i));
  for (const i of lineIndexes) {
    if (i >= 0 && i < count) levels[i] = Math.min(8, Math.max(0, (levels[i] ?? 0) + delta));
  }
  return levels;
}

export function toggleListType(shape: SlideShape, type: 'bullet' | 'number'): Partial<SlideShape> {
  return { listType: shape.listType === type ? 'none' : type };
}

/** CSS line-height for the spacing mode; exact/atLeast need fontScale. */
export function lineSpacingCss(shape: SlideShape, fontScale: number): string | number {
  if (shape.lineSpacingMode === 'multiple') return shape.lineHeight;
  const px = shape.lineSpacingPt * fontScale;
  // atLeast: at least the pt value, more when the font needs it.
  return shape.lineSpacingMode === 'exact'
    ? `${px}px`
    : `max(${px}px, ${shape.fontSize * fontScale * 1.2}px)`;
}

export const LINE_SPACING_PRESETS = [
  { id: 'single', label: 'Single', multiple: 1 },
  { id: 'one-half', label: '1.5 lines', multiple: 1.5 },
  { id: 'double', label: 'Double', multiple: 2 },
] as const;

/** Container CSS for paragraph format (direction, columns, margins, RTL). */
export function paragraphCss(shape: SlideShape): Record<string, string | number | undefined> {
  const writingMode =
    shape.textDirection === 'rotate90'
      ? 'vertical-rl'
      : shape.textDirection === 'rotate270'
        ? 'vertical-lr'
        : shape.textDirection === 'stacked'
          ? 'vertical-rl'
          : undefined;
  return {
    direction: shape.rtl ? 'rtl' : undefined,
    writingMode,
    textOrientation: shape.textDirection === 'stacked' ? 'upright' : undefined,
    columnCount: shape.columns > 1 ? shape.columns : undefined,
    columnGap: shape.columns > 1 ? `${shape.columnSpacingIn}in` : undefined,
    paddingLeft: `${shape.marginLeftIn}in`,
    paddingRight: `${shape.marginRightIn}in`,
    paddingTop: `${shape.marginTopIn}in`,
    paddingBottom: `${shape.marginBottomIn}in`,
    overflowWrap: shape.wordWrap ? 'break-word' : 'normal',
    whiteSpace: shape.wordWrap ? undefined : 'nowrap',
  };
}

export function textAlignCss(shape: SlideShape): Record<string, string | undefined> {
  return {
    textAlign: shape.align === 'distributed' ? 'justify' : shape.align,
    textAlignLast: shape.align === 'distributed' ? 'justify' : undefined,
  };
}

/** Rough text-height estimate (inches) for AutoFit shrink/resize. */
export function estimateTextHeightIn(shape: SlideShape): number {
  const charWidthIn = (shape.fontSize * 0.52) / 72;
  const usableW = Math.max(
    0.2,
    (shape.w - shape.marginLeftIn - shape.marginRightIn) / Math.max(1, shape.columns),
  );
  const charsPerLine = Math.max(1, Math.floor(usableW / charWidthIn));
  const lineIn =
    shape.lineSpacingMode === 'multiple'
      ? (shape.fontSize * shape.lineHeight) / 72
      : shape.lineSpacingPt / 72;
  let lines = 0;
  for (const line of paragraphLines(shape)) {
    const indent = line.level * shape.bulletIndentIn + shape.indentLeftIn;
    const effective = Math.max(1, charsPerLine - Math.floor(indent / charWidthIn));
    lines += Math.max(1, Math.ceil(Math.max(1, line.text.length) / effective));
  }
  const spacing = ((shape.spaceBeforePt + shape.spaceAfterPt) / 72) * Math.max(0, lines - 1);
  return lines * lineIn + spacing + shape.marginTopIn + shape.marginBottomIn;
}

/** Font scale factor for AutoFit shrink (1 when it already fits). */
export function autoFitScale(shape: SlideShape): number {
  if (shape.autoFit !== 'shrink') return 1;
  const needed = estimateTextHeightIn(shape);
  if (needed <= shape.h || needed <= 0) return 1;
  return Math.max(0.3, shape.h / needed);
}

/** Height the shape wants under AutoFit resize (inches). */
export function autoFitHeightIn(shape: SlideShape): number {
  return shape.autoFit === 'resize' ? Math.max(shape.h, estimateTextHeightIn(shape)) : shape.h;
}

export interface RulerTick {
  posIn: number;
  major: boolean;
  label?: string;
}

/** Ruler ticks every 1/8 inch, labelled each inch. */
export function rulerTicks(widthIn: number): RulerTick[] {
  const ticks: RulerTick[] = [];
  const steps = Math.floor(widthIn * 8);
  for (let i = 0; i <= steps; i++) {
    const posIn = i / 8;
    ticks.push(
      omitUndefined({ posIn, major: i % 8 === 0, label: i % 8 === 0 ? String(i / 8) : undefined }),
    );
  }
  return ticks;
}

export const LEADER_CHARS = { none: ' ', dot: '.', dash: '-', underscore: '_' } as const;

/** Expand tab characters to the next tab stop (default every 0.5in),
 * honouring stop alignment and leaders. charWidthIn is the average
 * glyph width used to convert positions to character counts. */
export function expandTabStops(
  text: string,
  stops: SlideShape['tabStops'],
  charWidthIn: number,
): string {
  if (!text.includes('\t')) return text;
  const sorted = [...stops].sort((a, b) => a.posIn - b.posIn);
  return text
    .split('\n')
    .map((line) => {
      const segments = line.split('\t');
      let out = segments[0] ?? [];
      for (let s = 1; s < segments.length; s++) {
        const segment = segments[s] ?? '';
        const currentIn = out.length * charWidthIn;
        const stop = sorted.find((t) => t.posIn > currentIn + 0.01) ?? {
          posIn: Math.ceil((currentIn + 0.01) / 0.5) * 0.5,
          align: 'left' as const,
          leader: 'none' as const,
        };
        const segmentIn = segment.length * charWidthIn;
        const targetIn =
          stop.align === 'right' || stop.align === 'decimal'
            ? stop.posIn - segmentIn
            : stop.align === 'center'
              ? stop.posIn - segmentIn / 2
              : stop.posIn;
        const padChars = Math.max(1, Math.round((targetIn - currentIn) / charWidthIn));
        out += LEADER_CHARS[stop.leader].repeat(padChars) + segment;
      }
      return out;
    })
    .join('\n');
}

/** Convert to SmartArt (§2.4 remaining item, layout catalogue §3.2/§16):
 * PowerPoint turns a text placeholder's paragraphs into a SmartArt
 * graphic in place — first-level paragraphs become nodes, deeper levels
 * ride inside their node. The shape keeps its box, id and source text,
 * so converting back (or undo) loses nothing. */

export type SmartArtGrouping = 'grouped' | 'flat' | 'topOnly';

export interface ConvertToSmartArtOptions {
  /** Layout id from SMARTART_LAYOUTS; unknown ids fall back to the suggestion. */
  layoutId?: string;
  /** grouped: sub-levels inside their node (PowerPoint default);
   * flat: every paragraph its own node; topOnly: shallowest level only. */
  grouping?: SmartArtGrouping;
  /** Node cap (the canvas/PPTX node geometry renders at most 12);
   * overflow paragraphs merge into the last node instead of dropping. */
  maxItems?: number;
}

export interface SmartArtConversionPreview {
  layoutId: string;
  grouping: SmartArtGrouping;
  items: string[];
  levels: number[];
  /** Non-blank source paragraphs considered. */
  sourceLines: number;
  /** Paragraphs merged into the last node by the node cap. */
  overflowMerged: number;
  /** Paragraphs skipped by topOnly grouping. */
  skippedLines: number;
}

export const CONVERTIBLE_KINDS: SlideShape['kind'][] = [
  'text',
  'rect',
  'ellipse',
  'triangle',
  'diamond',
  'arrow',
  'star',
];

export function canConvertToSmartArt(shape: SlideShape): boolean {
  return CONVERTIBLE_KINDS.includes(shape.kind) && shape.text.trim().length > 0;
}

export interface SourceParagraph {
  text: string;
  level: number;
}

/** Non-blank paragraphs with levels. A leading tab run counts as level
 * when no explicit list levels are stored (pasted outlines); a typed
 * marker matching the active list type is stripped so it is not doubled. */
function sourceParagraphs(shape: SlideShape): SourceParagraph[] {
  const hasLevels = shape.listLevels.some((level) => level > 0);
  const paragraphs: SourceParagraph[] = [];
  shape.text.split('\n').forEach((raw, index) => {
    const tabLevel = raw.match(/^\t+/)?.[0].length ?? 0;
    let text = raw.trim();
    if (!text) return;
    if (shape.listType === 'bullet' && shape.bulletChar && text.startsWith(shape.bulletChar)) {
      text = text.slice(shape.bulletChar.length).trim();
    } else if (shape.listType === 'number') {
      text = text.replace(/^(?:\(\d+\)|\d+[.)]|[a-zA-Z][.)]|[ivxIVX]+[.)])\s+/, '');
    }
    if (!text) return;
    const level = hasLevels ? lineLevel(shape, index) : Math.min(8, tabLevel);
    paragraphs.push({ text, level });
  });
  if (paragraphs.length === 0) return paragraphs;
  const shallowest = Math.min(...paragraphs.map((p) => p.level));
  return paragraphs.map((p) => ({ ...p, level: p.level - shallowest }));
}

/** Layout suggestion from the paragraph structure alone: nested text
 * reads as a hierarchy, a short flat list as a vertical box list. */
export function suggestSmartArtLayout(shape: SlideShape): string {
  const paragraphs = sourceParagraphs(shape);
  if (paragraphs.some((p) => p.level > 0)) return 'hierarchy-list';
  if (paragraphs.length <= 5) return 'vertical-list';
  return 'basic-list';
}

export function smartArtConversionPreview(
  shape: SlideShape,
  options: ConvertToSmartArtOptions = {},
): SmartArtConversionPreview | null {
  if (!canConvertToSmartArt(shape)) return null;
  const grouping = options.grouping ?? 'grouped';
  const layoutId = smartArtLayout(options.layoutId ?? '')?.id ?? suggestSmartArtLayout(shape);
  const maxItems = Math.min(12, Math.max(1, Math.round(options.maxItems ?? 12)));
  const paragraphs = sourceParagraphs(shape);
  const items: string[] = [];
  const levels: number[] = [];
  let skippedLines = 0;
  for (const paragraph of paragraphs) {
    if (grouping === 'topOnly' && paragraph.level > 0) {
      skippedLines += 1;
    } else if (grouping === 'grouped' && paragraph.level > 0 && items.length > 0) {
      items[items.length - 1] += `\n${'  '.repeat(paragraph.level)}${paragraph.text}`;
    } else {
      items.push(paragraph.text);
      levels.push(paragraph.level);
    }
  }
  let overflowMerged = 0;
  while (items.length > maxItems) {
    const extra = items.pop() ?? '';
    const extraLevel = levels.pop() ?? 0;
    items[items.length - 1] += `\n${'  '.repeat(extraLevel)}${extra.replaceAll('\n', '\n  ')}`;
    overflowMerged += 1;
  }
  return {
    layoutId,
    grouping,
    items: items.map((item) => item.slice(0, 2_000)),
    levels,
    sourceLines: paragraphs.length,
    overflowMerged,
    skippedLines,
  };
}

/** In-place patch turning the shape into a SmartArt graphic; null when
 * the shape carries no convertible text. Geometry, id, animations and
 * the source text/list format stay on the shape untouched. */
export function convertParagraphsToSmartArt(
  shape: SlideShape,
  options: ConvertToSmartArtOptions = {},
): Partial<SlideShape> | null {
  const preview = smartArtConversionPreview(shape, options);
  if (!preview) return null;
  const layout = smartArtLayout(preview.layoutId);
  return {
    kind: 'smartart',
    smartArtLayout: preview.layoutId,
    smartArtItems: preview.items,
    smartArtItemLevels: preview.levels,
    name: shape.name || `SmartArt: ${layout?.title ?? preview.layoutId}`,
    altText: shape.altText || preview.items.join(', ').slice(0, 1_000),
    fill: 'transparent',
    lineColor: 'transparent',
  };
}

/** Inverse: SmartArt nodes back to paragraphs. Grouped sub-level lines
 * (indented two spaces per level) expand to their own paragraphs, so a
 * grouped conversion round-trips text and levels exactly. */
export function convertSmartArtToParagraphs(shape: SlideShape): Partial<SlideShape> | null {
  if (shape.kind !== 'smartart' || shape.smartArtItems.length === 0) return null;
  const lines: string[] = [];
  const listLevels: number[] = [];
  shape.smartArtItems.forEach((item, itemIndex) => {
    const baseLevel = Math.min(8, Math.max(0, shape.smartArtItemLevels[itemIndex] ?? 0));
    item.split('\n').forEach((raw, lineIndex) => {
      const indent = raw.match(/^ +/)?.[0].length ?? 0;
      const text = raw.trim();
      if (!text) return;
      lines.push(text);
      listLevels.push(
        lineIndex === 0 ? baseLevel : Math.min(8, Math.max(baseLevel + 1, indent / 2)),
      );
    });
  });
  if (lines.length === 0) return null;
  return {
    kind: 'text',
    text: lines.join('\n'),
    listLevels,
    listType: shape.listType === 'none' ? 'bullet' : shape.listType,
  };
}
