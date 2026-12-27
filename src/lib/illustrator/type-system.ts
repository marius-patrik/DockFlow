/**
 * Type system depth (slice 25, parity §10): area type inside a closed path,
 * text wrap exclusions, type-area rows/columns, optimum-fit paragraph
 * composer, hyphenation/justification options, tabs, keep options, Touch
 * Type, selection ranges, spellcheck, font status/substitution, stylistic
 * sets, variable-font named instances, CJK vertical metrics, text variables
 * and style redefine. Pure; measure callbacks injected by caller.
 */
import {
  flattenSubpath,
  type HyphenationOptions,
  type JustificationOptions,
  type KeepOptions,
  type ParagraphAttrs,
  type Subpath,
  type TabStop,
  type TextNode,
  type TouchTypeChar,
  type TypeAreaOptions,
  type Vec,
  type VectorDocument,
} from './model';
import { hyphenationPoints, type Measure, wrapText } from './text';

export const defaultTypeAreaOptions = (): TypeAreaOptions => ({
  rows: 1,
  columns: 1,
  rowGutter: 12,
  columnGutter: 12,
  insetSpacing: 0,
  firstBaseline: 'ascent',
  firstBaselineMin: 0,
  autoSize: 'none',
  flow: 'columns-first',
});
export const defaultHyphenationOptions = (): HyphenationOptions => ({
  wordsLongerThan: 5,
  afterFirst: 2,
  beforeLast: 2,
  hyphenLimit: 0,
  hyphenationZone: 18,
  slider: 0.5,
  hyphenateCapitalised: false,
});
export const defaultJustificationOptions = (): JustificationOptions => ({
  wordSpacingMin: 80,
  wordSpacingDesired: 100,
  wordSpacingMax: 133,
  letterSpacingMin: 0,
  letterSpacingDesired: 0,
  letterSpacingMax: 0,
  glyphScalingMin: 100,
  glyphScalingDesired: 100,
  glyphScalingMax: 100,
  autoLeadingPercent: 120,
  singleWordJustify: 'justify-all',
});
export const defaultKeepOptions = (): KeepOptions => ({
  keepWithNext: 0,
  keepLinesTogether: false,
  widowControl: 2,
  orphanControl: 2,
});

// --- Area type inside a closed path / text wrap ------------------------------
/** Horizontal span(s) of a closed shape at height y (scanline, even-odd). */
export function scanlineSpans(subpaths: Subpath[], y: number): { x0: number; x1: number }[] {
  const xs: number[] = [];
  for (const sp of subpaths) {
    const raw = flattenSubpath(sp, 32);
    const pts = raw.filter((pt, i) => i === 0 || pt.x !== raw[i - 1].x || pt.y !== raw[i - 1].y);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a.y === b.y) continue;
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) {
        xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
    }
  }
  xs.sort((p, q) => p - q);
  const spans: { x0: number; x1: number }[] = [];
  for (let i = 0; i + 1 < xs.length; i += 2) spans.push({ x0: xs[i], x1: xs[i + 1] });
  return spans;
}
export interface AreaLine {
  text: string;
  x: number;
  y: number; // baseline
  width: number;
  available: number;
  hyphenated: boolean;
  paragraphIndex: number;
  lastOfParagraph: boolean;
}
/**
 * Lay text inside a closed path: each line's available width comes from the
 * scanline span at that baseline (widest span), inset applied. Lines that
 * fall outside the shape are skipped downward until text or shape ends.
 */
export function layoutAreaInPath(
  text: string,
  subpaths: Subpath[],
  opts: {
    origin: Vec;
    leading: number;
    firstBaselineOffset: number;
    inset?: number;
    measure: Measure;
    hyphenate?: boolean;
    language?: string;
    maxLines?: number;
  },
): { lines: AreaLine[]; overflow: string } {
  const inset = opts.inset ?? 0;
  const ys = subpaths.flatMap((sp) => flattenSubpath(sp, 16).map((p) => p.y));
  const bottom = Math.max(...ys, opts.origin.y);
  const lines: AreaLine[] = [];
  let remaining = text;
  let y = opts.origin.y + opts.firstBaselineOffset;
  let guard = 0;
  while (remaining.trim() && y <= bottom && guard++ < 500) {
    const spans = scanlineSpans(subpaths, y - opts.leading * 0.35)
      .map((s) => ({ x0: s.x0 + inset, x1: s.x1 - inset }))
      .filter((s) => s.x1 - s.x0 > 8)
      .sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0));
    if (!spans.length) {
      y += opts.leading;
      continue;
    }
    const span = spans[0];
    const wrapped = wrapText(remaining, opts.measure, () => span.x1 - span.x0, {
      hyphenate: opts.hyphenate,
      language: opts.language,
      maxLines: 1,
    });
    const line = wrapped.lines[0];
    if (!line) break;
    lines.push({
      text: line.text,
      x: span.x0,
      y,
      width: line.width,
      available: span.x1 - span.x0,
      hyphenated: line.hyphenated,
      paragraphIndex: line.paragraphIndex,
      lastOfParagraph: line.lastOfParagraph,
    });
    // Consume the placed words (hyphenated fragment stays joined).
    const placed = line.hyphenated ? line.text.replace(/-$/, '') : line.text;
    const idx = remaining.indexOf(placed.split(' ')[0]);
    remaining = remaining.slice(idx + placed.length).replace(/^\s+/, '');
    y += opts.leading;
    if (opts.maxLines && lines.length >= opts.maxLines) break;
  }
  return { lines, overflow: remaining.trim() };
}
/** Subtract wrap-object spans (offset, optional invert) from a frame span. */
export function wrapExclusionSpans(
  frame: { x0: number; x1: number },
  wrapSubpaths: Subpath[],
  y: number,
  offset: number,
  invert = false,
): { x0: number; x1: number }[] {
  const blocked = scanlineSpans(wrapSubpaths, y).map((s) => ({
    x0: s.x0 - offset,
    x1: s.x1 + offset,
  }));
  if (invert)
    return blocked
      .map((s) => ({ x0: Math.max(frame.x0, s.x0), x1: Math.min(frame.x1, s.x1) }))
      .filter((s) => s.x1 > s.x0);
  let spans = [frame];
  for (const b of blocked) {
    spans = spans.flatMap((s) => {
      if (b.x1 <= s.x0 || b.x0 >= s.x1) return [s];
      const out: { x0: number; x1: number }[] = [];
      if (b.x0 > s.x0) out.push({ x0: s.x0, x1: b.x0 });
      if (b.x1 < s.x1) out.push({ x0: b.x1, x1: s.x1 });
      return out;
    });
  }
  return spans.filter((s) => s.x1 - s.x0 > 4);
}

// --- Type area rows/columns ---------------------------------------------------
export interface TypeAreaCell {
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
}
export function typeAreaCells(
  frame: { x: number; y: number; width: number; height: number },
  o: TypeAreaOptions,
): TypeAreaCell[] {
  const rows = Math.max(1, o.rows);
  const cols = Math.max(1, o.columns);
  const innerW = frame.width - o.insetSpacing * 2;
  const innerH = frame.height - o.insetSpacing * 2;
  const cellW = (innerW - o.columnGutter * (cols - 1)) / cols;
  const cellH = (innerH - o.rowGutter * (rows - 1)) / rows;
  const cells: TypeAreaCell[] = [];
  const order: [number, number][] = [];
  if (o.flow === 'rows-first')
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) order.push([r, c]);
  else for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) order.push([r, c]);
  order.forEach(([r, c], index) => {
    cells.push({
      x: frame.x + o.insetSpacing + c * (cellW + o.columnGutter),
      y: frame.y + o.insetSpacing + r * (cellH + o.rowGutter),
      width: cellW,
      height: cellH,
      index,
    });
  });
  return cells;
}
/** First-baseline offset from frame top for the chosen metric. */
export function firstBaselineOffset(o: TypeAreaOptions, fontSize: number): number {
  const base = {
    ascent: fontSize * 0.8,
    'cap-height': fontSize * 0.7,
    leading: fontSize * 1.2,
    'x-height': fontSize * 0.5,
    'em-box': fontSize,
    fixed: o.firstBaselineMin,
  }[o.firstBaseline];
  return Math.max(base, o.firstBaseline === 'fixed' ? 0 : o.firstBaselineMin);
}
/** Auto-size: grow frame to fit laid-out lines per autoSize mode. */
export function autoSizeFrame(
  frame: { width: number; height: number },
  lines: { width: number }[],
  leading: number,
  o: TypeAreaOptions,
): { width: number; height: number } {
  const needW = Math.max(0, ...lines.map((l) => l.width)) + o.insetSpacing * 2;
  const needH = lines.length * leading + o.insetSpacing * 2;
  return {
    width:
      o.autoSize === 'width' || o.autoSize === 'both' ? Math.max(frame.width, needW) : frame.width,
    height:
      o.autoSize === 'height' || o.autoSize === 'both'
        ? Math.max(frame.height, needH)
        : frame.height,
  };
}
/** Fit Headline: font size that makes the text span the frame width. */
export function fitHeadlineSize(
  text: string,
  frameWidth: number,
  measureAt: (size: number) => Measure,
): number {
  const w = measureAt(100)(text);
  return w > 0 ? Math.round((frameWidth / w) * 100 * 10) / 10 : 100;
}
/** Optical margin: hanging offset for leading/trailing punctuation. */
export function opticalMarginOffset(
  line: string,
  fontSize: number,
): { left: number; right: number } {
  const hang = (ch: string) =>
    '.,;:!?'.includes(ch)
      ? fontSize * 0.08
      : '“‘(['.includes(ch)
        ? fontSize * 0.06
        : '”’)]-–—'.includes(ch)
          ? fontSize * 0.05
          : 0;
  return { left: hang(line[0] ?? ''), right: hang(line[line.length - 1] ?? '') };
}

// --- Paragraph composer (optimum-fit DP) vs single-line (greedy) -------------
export interface ComposedLine {
  text: string;
  width: number;
  slack: number;
  hyphenated: boolean;
}
/**
 * Adobe Paragraph Composer equivalent: dynamic-programming optimum-fit over
 * word breakpoints minimising squared slack (+ hyphen penalty scaled by the
 * hyphenation slider), honouring hyphenation options. Single-line composer
 * is the greedy wrapText path; both share the measure callback.
 */
export function composeParagraph(
  text: string,
  measure: Measure,
  available: number,
  opts: {
    hyphenation?: HyphenationOptions;
    language?: string;
    justification?: JustificationOptions;
  } = {},
): ComposedLine[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const h = opts.hyphenation;
  // Break opportunities: word ends + hyphen points inside long words.
  interface Token {
    text: string;
    wordIndex: number;
    hyphenBreak: boolean;
  }
  const tokens: Token[] = [];
  words.forEach((word, wi) => {
    const canHyphen =
      h && word.length > h.wordsLongerThan && (h.hyphenateCapitalised || !/^\p{Lu}/u.test(word));
    const points = canHyphen
      ? hyphenationPoints(word, opts.language).filter(
          (pt) => pt >= h.afterFirst && word.length - pt >= h.beforeLast,
        )
      : [];
    let start = 0;
    for (const pt of points) {
      tokens.push({ text: word.slice(start, pt), wordIndex: wi, hyphenBreak: true });
      start = pt;
    }
    tokens.push({ text: word.slice(start), wordIndex: wi, hyphenBreak: false });
  });
  const lineText = (from: number, to: number) => {
    let out = '';
    for (let i = from; i <= to; i++) {
      if (i > from && tokens[i - 1].hyphenBreak) out += tokens[i].text;
      else out += (out ? ' ' : '') + tokens[i].text;
    }
    return out + (tokens[to].hyphenBreak ? '-' : '');
  };
  const n = tokens.length;
  const cost = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
  const next = new Array<number>(n).fill(-1);
  const hyphenPenalty = 400 * (1 + (h?.slider ?? 0.5) * 4);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i; j < n; j++) {
      const w = measure(lineText(i, j));
      if (w > available && j > i) break;
      const slack = Math.max(0, available - w);
      const isLast = j === n - 1;
      const lineCost =
        (isLast ? slack * 0.01 : slack * slack) + (tokens[j].hyphenBreak ? hyphenPenalty : 0);
      const total = lineCost + (isLast ? 0 : cost[j + 1]);
      if (total < cost[i]) {
        cost[i] = total;
        next[i] = j;
      }
      if (w > available) break;
    }
  }
  const lines: ComposedLine[] = [];
  let i = 0;
  let hyphenRun = 0;
  while (i < n && next[i] >= 0) {
    const j = next[i];
    const t = lineText(i, j);
    const hyphenated = tokens[j].hyphenBreak;
    hyphenRun = hyphenated ? hyphenRun + 1 : 0;
    lines.push({
      text: t,
      width: measure(t),
      slack: Math.max(0, available - measure(t)),
      hyphenated,
    });
    i = j + 1;
  }
  return lines;
}
/** Justification stretch for a line: word/letter/glyph scaling within limits. */
export function justificationStretch(
  naturalWidth: number,
  available: number,
  spaces: number,
  j: JustificationOptions,
): {
  wordSpacingPercent: number;
  letterSpacingPercent: number;
  glyphScalingPercent: number;
  fits: boolean;
} {
  const extra = available - naturalWidth;
  const spaceWidth = spaces > 0 ? naturalWidth / Math.max(1, spaces * 6) : 0;
  const perSpace = spaces > 0 ? extra / spaces : 0;
  const wordPct = spaceWidth > 0 ? 100 + (perSpace / spaceWidth) * 100 : 100;
  const clamped = Math.max(j.wordSpacingMin, Math.min(j.wordSpacingMax, wordPct));
  return {
    wordSpacingPercent: Math.round(clamped * 10) / 10,
    letterSpacingPercent: Math.max(
      j.letterSpacingMin,
      Math.min(j.letterSpacingMax, j.letterSpacingDesired),
    ),
    glyphScalingPercent: Math.max(
      j.glyphScalingMin,
      Math.min(j.glyphScalingMax, j.glyphScalingDesired),
    ),
    fits: wordPct >= j.wordSpacingMin && wordPct <= j.wordSpacingMax,
  };
}
/** Keep options: lines to push to next frame to satisfy widow/orphan/keep. */
export function keepPushCount(
  totalLines: number,
  linesInFrame: number,
  keep: KeepOptions,
  isLastParagraph: boolean,
): number {
  if (linesInFrame >= totalLines) return 0;
  let push = 0;
  const remaining = totalLines - linesInFrame;
  if (remaining < keep.widowControl) push = Math.max(push, keep.widowControl - remaining);
  if (linesInFrame < keep.orphanControl) push = Math.max(push, linesInFrame);
  if (keep.keepLinesTogether && !isLastParagraph) push = Math.max(push, linesInFrame);
  if (keep.keepWithNext > 0 && remaining <= keep.keepWithNext) push = Math.max(push, 1);
  return Math.min(push, linesInFrame);
}

// --- Tabs ----------------------------------------------------------------------
export function defaultTabStops(width: number, every = 36): TabStop[] {
  const stops: TabStop[] = [];
  for (let x = every; x < width; x += every) stops.push({ position: x, align: 'left' });
  return stops;
}
/** Expand a tabbed line: segments positioned at tab stops, leaders filled. */
export function expandTabs(
  line: string,
  stops: TabStop[],
  measure: Measure,
): { text: string; x: number; leader?: string }[] {
  const segments = line.split('\t');
  const out: { text: string; x: number; leader?: string }[] = [];
  let x = 0;
  segments.forEach((segment, i) => {
    if (i === 0) {
      out.push({ text: segment, x: 0 });
      x = measure(segment);
      return;
    }
    const stop = stops.find((s) => s.position > x) ?? { position: x + 36, align: 'left' as const };
    const w = measure(segment);
    const start =
      stop.align === 'right' || stop.align === 'decimal'
        ? stop.position - w
        : stop.align === 'center'
          ? stop.position - w / 2
          : stop.position;
    out.push({ text: segment, x: Math.max(x, start), leader: stop.leader });
    x = Math.max(x, start) + w;
  });
  return out;
}
export function clearAllTabs(): TabStop[] {
  return [];
}

// --- Touch Type / selection ranges ---------------------------------------------
export function setTouchTypeChar(
  node: TextNode,
  index: number,
  patch: Partial<TouchTypeChar>,
): TextNode {
  const list = [...(node.touchType ?? [])];
  const at = list.findIndex((c) => c.index === index);
  const base: TouchTypeChar = { index, dx: 0, dy: 0, scaleX: 100, scaleY: 100, rotation: 0 };
  if (at >= 0) list[at] = { ...list[at], ...patch, index };
  else list.push({ ...base, ...patch, index });
  return { ...node, touchType: list, glyphSubpaths: undefined };
}
export type SelectionGranularity = 'character' | 'word' | 'line' | 'paragraph' | 'story';
/** Click-count selection range (1 char, 2 word, 3 line, 4 paragraph, 5 story). */
export function selectionRange(
  text: string,
  offset: number,
  granularity: SelectionGranularity,
): { start: number; end: number } {
  const at = Math.max(0, Math.min(offset, text.length));
  if (granularity === 'story') return { start: 0, end: text.length };
  if (granularity === 'character') return { start: at, end: Math.min(text.length, at + 1) };
  if (granularity === 'paragraph' || granularity === 'line') {
    const start = text.lastIndexOf('\n', at - 1) + 1;
    const nl = text.indexOf('\n', at);
    return { start, end: nl === -1 ? text.length : nl };
  }
  const isWord = (ch: string) => /[\p{L}\p{N}'’-]/u.test(ch);
  let start = at;
  let end = at;
  while (start > 0 && isWord(text[start - 1])) start--;
  while (end < text.length && isWord(text[end])) end++;
  return start === end ? { start: at, end: Math.min(text.length, at + 1) } : { start, end };
}

// --- Spellcheck / fonts ----------------------------------------------------------
const DICTIONARIES: Record<string, string[]> = {
  en: 'the of and a to in is you that it he was for on are as with his they i at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part design type text font colour color print page document vector illustrator headline paragraph character story'.split(
    ' ',
  ),
  cs: 'a v se na je to že s z do i o po za ale jako k od pro tak si by u ke byl jsou ve jeho její toto ten ta ty když už co jen také být má být dobrý den'.split(
    ' ',
  ),
  sk: 'a v sa na je to že s z do i o po za ale ako k od pre tak si by u ku bol sú vo jeho jej toto ten tá tie keď už čo len tiež byť má dobrý deň'.split(
    ' ',
  ),
};
export interface SpellIssue {
  word: string;
  start: number;
  end: number;
  suggestions: string[];
}
export function spellcheck(
  text: string,
  language = 'en',
  userDictionary: string[] = [],
): SpellIssue[] {
  const dict = new Set([
    ...(DICTIONARIES[language.slice(0, 2)] ?? DICTIONARIES.en),
    ...userDictionary.map((w) => w.toLocaleLowerCase()),
  ]);
  const issues: SpellIssue[] = [];
  for (const match of text.matchAll(/[\p{L}][\p{L}'’-]*/gu)) {
    const word = match[0];
    const lower = word.toLocaleLowerCase();
    if (dict.has(lower) || /^\p{Lu}/u.test(word)) continue;
    const suggestions = [...dict]
      .filter((d) => Math.abs(d.length - lower.length) <= 2 && d[0] === lower[0])
      .slice(0, 3);
    issues.push({ word, start: match.index, end: match.index + word.length, suggestions });
  }
  return issues;
}
export interface FontStatus {
  family: string;
  installed: boolean;
  substitute?: string;
  colourFont: boolean; // COLR/CPAL or SVG-in-OpenType by family-name heuristic + caller flags
  emoji: boolean;
}
const COLOUR_FONT_HINTS = [
  'color',
  'colour',
  'colr',
  'twemoji',
  'noto color emoji',
  'apple color emoji',
  'segoe ui emoji',
];
export function fontStatus(
  usedFamilies: string[],
  installedFamilies: string[],
  flags: Record<string, { colour?: boolean; emoji?: boolean }> = {},
): FontStatus[] {
  const installed = new Map(installedFamilies.map((f) => [f.toLocaleLowerCase(), f]));
  return [...new Set(usedFamilies)].map((family) => {
    const hit = installed.get(family.toLocaleLowerCase());
    const lower = family.toLocaleLowerCase();
    return {
      family,
      installed: Boolean(hit),
      substitute: hit
        ? undefined
        : (installedFamilies.find((f) => /sans/i.test(f)) ?? installedFamilies[0]),
      colourFont: flags[family]?.colour ?? COLOUR_FONT_HINTS.some((h) => lower.includes(h)),
      emoji: flags[family]?.emoji ?? /emoji|pictograph|symbol/i.test(family),
    };
  });
}
/** Find Font: every text node using a family (for replace-all). */
export function findFontNodes(doc: VectorDocument, family: string): string[] {
  return doc.nodes
    .filter((n) => n.kind === 'text' && (n.character?.fontFamily ?? 'Noto Sans') === family)
    .map((n) => n.id);
}
export function replaceFont(doc: VectorDocument, from: string, to: string): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.kind === 'text' && (n.character?.fontFamily ?? 'Noto Sans') === from
        ? { ...n, character: { ...n.character, fontFamily: to }, glyphSubpaths: undefined }
        : n,
    ),
  };
}

// --- OpenType sets / variable instances / CJK -----------------------------------
export const STYLISTIC_SETS: { tag: string; name: string }[] = Array.from(
  { length: 20 },
  (_, i) => ({
    tag: `ss${String(i + 1).padStart(2, '0')}`,
    name: `Stylistic Set ${i + 1}`,
  }),
);
export interface NamedInstance {
  name: string;
  coordinates: Record<string, number>;
}
/** Named instances from variation axes (weight/width/optical presets). */
export function namedInstances(
  axes: Record<string, { min: number; default: number; max: number }>,
): NamedInstance[] {
  const out: NamedInstance[] = [
    {
      name: 'Regular',
      coordinates: Object.fromEntries(Object.entries(axes).map(([t, a]) => [t, a.default])),
    },
  ];
  const wght = axes.wght;
  if (wght) {
    for (const [name, value] of [
      ['Thin', 100],
      ['Light', 300],
      ['Medium', 500],
      ['Semibold', 600],
      ['Bold', 700],
      ['Black', 900],
    ] as const) {
      if (value >= wght.min && value <= wght.max)
        out.push({ name, coordinates: { ...out[0].coordinates, wght: value } });
    }
  }
  return out;
}
/** CJK vertical metrics status: advance/rotation class per character. */
export function verticalMetrics(text: string): {
  char: string;
  advanceEm: number;
  rotated: boolean;
  kinsoku: 'start-prohibited' | 'end-prohibited' | 'none';
}[] {
  return [...text].map((char) => {
    const code = char.codePointAt(0) ?? 0;
    const cjk =
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef);
    return {
      char,
      advanceEm: cjk ? 1 : 0.5,
      rotated: !cjk && /[\p{L}\p{N}]/u.test(char),
      kinsoku: '、。）」』】'.includes(char)
        ? 'start-prohibited'
        : '（「『【'.includes(char)
          ? 'end-prohibited'
          : 'none',
    };
  });
}

// --- Styles redefine / next style / variables ------------------------------------
/** Redefine a character style from a node's direct attrs (clears overrides). */
export function redefineCharacterStyle(
  doc: VectorDocument,
  styleId: string,
  fromNodeId: string,
): VectorDocument {
  const node = doc.nodes.find((n) => n.id === fromNodeId && n.kind === 'text');
  if (!node || node.kind !== 'text') return doc;
  return {
    ...doc,
    characterStyles: doc.characterStyles.map((s) =>
      s.id === styleId ? { ...s, attrs: { ...s.attrs, ...node.character } } : s,
    ),
    nodes: doc.nodes.map((n) =>
      n.id === fromNodeId && n.kind === 'text'
        ? { ...n, character: undefined, glyphSubpaths: undefined }
        : n,
    ),
  };
}
export function redefineParagraphStyle(
  doc: VectorDocument,
  styleId: string,
  fromNodeId: string,
): VectorDocument {
  const node = doc.nodes.find((n) => n.id === fromNodeId && n.kind === 'text');
  if (!node || node.kind !== 'text') return doc;
  return {
    ...doc,
    paragraphStyles: doc.paragraphStyles.map((s) =>
      s.id === styleId
        ? {
            ...s,
            attrs: { ...s.attrs, ...node.paragraph },
            character: { ...s.character, ...node.character },
          }
        : s,
    ),
    nodes: doc.nodes.map((n) =>
      n.id === fromNodeId && n.kind === 'text'
        ? { ...n, paragraph: undefined, character: undefined, glyphSubpaths: undefined }
        : n,
    ),
  };
}
/** Next-style chain for consecutive paragraphs (cycle-safe). */
export function nextStyleChain(doc: VectorDocument, startStyleId: string, count: number): string[] {
  const out: string[] = [];
  let cursor: string | undefined = startStyleId;
  for (let i = 0; i < count && cursor; i++) {
    out.push(cursor);
    cursor = doc.paragraphStyles.find((s) => s.id === cursor)?.nextStyleId ?? cursor;
    if (out.length > 1 && cursor === out[out.length - 1]) break;
  }
  return out;
}
/** Text variables: {{name}} bound from a variable map (§19 bridge). */
export function bindTextVariables(
  text: string,
  variables: Record<string, string>,
): { text: string; missing: string[] } {
  const missing: string[] = [];
  const bound = text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, name: string) => {
    if (name in variables) return variables[name];
    missing.push(name);
    return `{{${name}}}`;
  });
  return { text: bound, missing };
}
/** Thread ports: in/out port state per threaded node (show-threads data). */
export function threadPorts(
  doc: VectorDocument,
): { nodeId: string; inPort: 'empty' | 'threaded'; outPort: 'empty' | 'threaded' | 'overset' }[] {
  const targets = new Set(
    doc.nodes.flatMap((n) => (n.kind === 'text' && n.threadNextId ? [n.threadNextId] : [])),
  );
  return doc.nodes
    .filter(
      (n): n is TextNode =>
        n.kind === 'text' && (n.mode === 'area' || Boolean(n.threadNextId) || targets.has(n.id)),
    )
    .map((n) => ({
      nodeId: n.id,
      inPort: targets.has(n.id) ? ('threaded' as const) : ('empty' as const),
      outPort: n.threadNextId
        ? ('threaded' as const)
        : n.overflowText
          ? ('overset' as const)
          : ('empty' as const),
    }));
}
export type { ParagraphAttrs };
