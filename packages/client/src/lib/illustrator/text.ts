/**
 * Type system (slice 4): character/paragraph attribute resolution, case and
 * punctuation transforms, hyphenation, line wrapping against a measure
 * callback, type-on-a-path glyph placement, create-outlines, point/area
 * conversion and threaded-text linking. Pure and shared client/server;
 * shaping itself is server-side HarfBuzz (packages/server/src/illustrator.ts).
 */
import {
  type CharacterAttrs,
  flattenSubpath,
  newId,
  nodeSubpaths,
  type ParagraphAttrs,
  type Subpath,
  type TextNode,
  type TypeOnPathEffect,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';

/** Illustrator text sizes (pt): new point/area text, type-on-path,
 * template headlines and dimension labels. Document content, not UI. */
export const ILLUSTRATOR_TEXT_FONT_SIZE = {
  point: 48,
  path: 32,
  templateHeadline: 32,
  dimensionLabel: 11,
} as const;

export const defaultCharacterAttrs = (
  fontSize: number = ILLUSTRATOR_TEXT_FONT_SIZE.point,
): CharacterAttrs => ({
  fontFamily: 'Noto Sans',
  fontSize,
  leading: 0,
  tracking: 0,
  baselineShift: 0,
  horizontalScale: 100,
  verticalScale: 100,
  rotation: 0,
  caps: 'none',
  position: 'normal',
  underline: false,
  strikethrough: false,
  kerning: 'metrics',
  features: {},
  variations: {},
});
export const defaultParagraphAttrs = (): ParagraphAttrs => ({
  align: 'left',
  firstLineIndent: 0,
  leftIndent: 0,
  rightIndent: 0,
  spaceBefore: 0,
  spaceAfter: 0,
  hyphenate: false,
  language: 'en',
  list: 'none',
  hangingPunctuation: false,
});
/** Resolve a text node's effective attrs: defaults ← styles ← direct. */
export function resolveTextAttrs(
  doc: VectorDocument,
  node: TextNode,
): { character: CharacterAttrs; paragraph: ParagraphAttrs } {
  const character = defaultCharacterAttrs(node.fontSize);
  const paragraph = defaultParagraphAttrs();
  const paraStyle = doc.paragraphStyles.find((s) => s.id === node.paragraphStyleId);
  if (paraStyle) {
    // based-on chain, root first
    const chain = [paraStyle];
    let cursor = paraStyle;
    while (cursor.basedOnId) {
      const parent = doc.paragraphStyles.find((s) => s.id === cursor.basedOnId);
      if (!parent || chain.includes(parent)) break;
      chain.unshift(parent);
      cursor = parent;
    }
    for (const style of chain) {
      Object.assign(paragraph, style.attrs);
      if (style.character) Object.assign(character, style.character);
    }
  }
  const charStyle = doc.characterStyles.find((s) => s.id === node.characterStyleId);
  if (charStyle) Object.assign(character, charStyle.attrs);
  if (node.paragraph) Object.assign(paragraph, node.paragraph);
  if (node.character) Object.assign(character, node.character);
  character.fontSize = node.character?.fontSize ?? charStyle?.attrs.fontSize ?? node.fontSize;
  return { character, paragraph };
}
export const leadingOf = (c: CharacterAttrs) => (c.leading > 0 ? c.leading : c.fontSize * 1.2);

// --- Case / punctuation / find-replace --------------------------------------
export type CaseMode = 'upper' | 'lower' | 'title' | 'sentence';
export function changeCase(text: string, mode: CaseMode): string {
  if (mode === 'upper') return text.toLocaleUpperCase();
  if (mode === 'lower') return text.toLocaleLowerCase();
  if (mode === 'title')
    return text
      .toLocaleLowerCase()
      .replace(/(^|[\s(\u201c\u2018-])(\p{L})/gu, (_, p, ch) => p + ch.toLocaleUpperCase());
  return text
    .toLocaleLowerCase()
    .replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (m) => m.toLocaleUpperCase());
}
/** Smart punctuation: curly quotes, em/en dashes, ellipsis, fractions. */
export function smartPunctuation(text: string): string {
  return text
    .replace(/\.\.\./g, '…')
    .replace(/--/g, '—')
    .replace(/(\d)\s*-\s*(\d)/g, '$1–$2')
    .replace(/(^|[\s([{])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([{])'/g, '$1‘')
    .replace(/(\p{L})'(\p{L})/gu, '$1’$2')
    .replace(/'/g, '’')
    .replace(/\b1\/2\b/g, '½')
    .replace(/\b1\/4\b/g, '¼')
    .replace(/\b3\/4\b/g, '¾');
}
export function findReplaceInDocument(
  doc: VectorDocument,
  find: string,
  replace: string,
  opts: { caseSensitive?: boolean; wholeWord?: boolean } = {},
): { document: VectorDocument; count: number } {
  if (!find) return { document: doc, count: 0 };
  const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    opts.wholeWord ? `\\b${escaped}\\b` : escaped,
    opts.caseSensitive ? 'g' : 'gi',
  );
  let count = 0;
  const nodes = doc.nodes.map((node) => {
    if (node.kind !== 'text') return node;
    const text = node.text.replace(pattern, () => {
      count++;
      return replace;
    });
    return text === node.text ? node : { ...node, text, glyphSubpaths: undefined };
  });
  return { document: { ...doc, nodes }, count };
}
export function transformDocumentText(
  doc: VectorDocument,
  fn: (text: string) => string,
  nodeIds?: string[],
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.kind === 'text' && (!nodeIds || nodeIds.includes(node.id))
        ? { ...node, text: fn(node.text), glyphSubpaths: undefined }
        : node,
    ),
  };
}

// --- Hyphenation -------------------------------------------------------------
const VOWELS: Record<string, string> = {
  en: 'aeiouyAEIOUY',
  cs: 'aeiouyáéěíóúůýAEIOUYÁÉĚÍÓÚŮÝ',
  sk: 'aeiouyáäéíóôúýAEIOUYÁÄÉÍÓÔÚÝ',
};
/** Candidate break offsets inside a word (after a vowel group, ≥2 chars each side). */
export function hyphenationPoints(word: string, language = 'en'): number[] {
  const vowels = VOWELS[language.slice(0, 2)] ?? VOWELS.en ?? 'aeiouyAEIOUY';
  const points: number[] = [];
  for (let i = 2; i < word.length - 1; i++) {
    const prevVowel = vowels.includes(word.charAt(i - 1));
    const curVowel = vowels.includes(word.charAt(i));
    // break before a consonant that follows a vowel: "hy-phen", "do-bry"
    if (prevVowel && !curVowel && i >= 2 && word.length - i >= 2) points.push(i);
  }
  return points;
}

// --- Wrapping ----------------------------------------------------------------
export interface WrappedLine {
  text: string;
  /** Advance width in points (measured). */
  width: number;
  paragraphIndex: number;
  firstOfParagraph: boolean;
  lastOfParagraph: boolean;
  hyphenated: boolean;
}
export type Measure = (text: string) => number;
/**
 * Greedy line breaking for area type. `widthForLine` gives the available
 * width (points) for a line given its paragraph/first-line state, so indents
 * and wrap-around shapes plug in. Overflow beyond maxLines is returned.
 */
export function wrapText(
  text: string,
  measure: Measure,
  widthForLine: (paragraphIndex: number, firstOfParagraph: boolean) => number,
  opts: { hyphenate?: boolean; language?: string; maxLines?: number } = {},
): { lines: WrappedLine[]; overflow: string } {
  const lines: WrappedLine[] = [];
  const paragraphs = text.split('\n');
  for (let p = 0; p < paragraphs.length; p++) {
    const words = (paragraphs[p] ?? '').split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push({
        text: '',
        width: 0,
        paragraphIndex: p,
        firstOfParagraph: true,
        lastOfParagraph: true,
        hyphenated: false,
      });
      continue;
    }
    let current = '';
    let first = true;
    const push = (lineText: string, hyphenated: boolean) => {
      lines.push({
        text: lineText,
        width: measure(lineText),
        paragraphIndex: p,
        firstOfParagraph: first,
        lastOfParagraph: false,
        hyphenated,
      });
      first = false;
    };
    let i = 0;
    while (i < words.length) {
      const word = words[i];
      if (word === undefined) break;
      const candidate = current ? `${current} ${word}` : word;
      const available = widthForLine(p, first);
      if (measure(candidate) <= available || !current) {
        if (measure(candidate) <= available) {
          current = candidate;
          i++;
          continue;
        }
        // Single word wider than the line: hyphenate or hard-break.
        if (opts.hyphenate) {
          const points = hyphenationPoints(word, opts.language);
          const fit = [...points]
            .reverse()
            .find((pt) => measure(`${word.slice(0, pt)}-`) <= available);
          if (fit) {
            push(`${word.slice(0, fit)}-`, true);
            words[i] = word.slice(fit);
            continue;
          }
        }
        push(word, false);
        i++;
        continue;
      }
      push(current, false);
      current = '';
    }
    if (current) push(current, false);
    const last = lines[lines.length - 1];
    if (last && last.paragraphIndex === p) last.lastOfParagraph = true;
  }
  if (opts.maxLines !== undefined && lines.length > opts.maxLines) {
    const overflowLines = lines.splice(opts.maxLines);
    return { lines, overflow: overflowLines.map((l) => l.text).join(' ') };
  }
  return { lines, overflow: '' };
}
/** List prefix for a paragraph (bullet / number), Illustrator-style. */
export function listPrefix(list: ParagraphAttrs['list'], paragraphIndex: number): string {
  if (list === 'bullet') return '•\t';
  if (list === 'number') return `${paragraphIndex + 1}.\t`;
  return '';
}

// --- Create outlines / conversion / threading --------------------------------
/** Create Outlines: live text → compound path node, appearance preserved. */
export function createOutlines(node: TextNode): VectorNode {
  return {
    kind: 'path',
    id: newId(),
    name: `${node.name} outlines`,
    subpaths: nodeSubpaths(node),
    fillRule: 'evenodd',
    appearance: structuredClone(node.appearance),
    visible: node.visible,
    locked: node.locked,
  };
}
export function convertTextMode(node: TextNode, mode: 'point' | 'area'): TextNode {
  if (mode === 'area')
    return {
      ...node,
      mode,
      width: node.width ?? 300,
      height: node.height ?? 200,
      glyphSubpaths: undefined,
    };
  return { ...node, mode, glyphSubpaths: undefined };
}
/** Link two area-text nodes into a thread (overflow flows first → second). */
export function linkThread(doc: VectorDocument, fromId: string, toId: string): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === fromId && n.kind === 'text' ? { ...n, threadNextId: toId } : n,
    ),
  };
}
export function breakThread(doc: VectorDocument, fromId: string): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === fromId && n.kind === 'text' ? { ...n, threadNextId: undefined } : n,
    ),
  };
}
/** Ordered thread chain starting at a node (cycle-safe). */
export function threadChain(doc: VectorDocument, startId: string): TextNode[] {
  const chain: TextNode[] = [];
  const seen = new Set<string>();
  let cursor: VectorNode | undefined = doc.nodes.find((n) => n.id === startId);
  while (cursor && cursor.kind === 'text' && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.push(cursor);
    const nextId = cursor.threadNextId;
    cursor = nextId ? doc.nodes.find((n) => n.id === nextId) : undefined;
  }
  return chain;
}

// --- Type on a path ------------------------------------------------------------
export interface ShapedGlyph {
  /** Outline subpaths in em units, y-up, origin at glyph origin. */
  subpaths: Subpath[];
  advance: number; // em
  cluster: number;
}
interface PathSample {
  point: Vec;
  tangent: Vec; // unit
  length: number; // cumulative
}
function samplePath(subpaths: Subpath[]): { samples: PathSample[]; total: number } {
  const samples: PathSample[] = [];
  let total = 0;
  for (const sp of subpaths) {
    const pts = flattenSubpath(sp, 32);
    for (let i = 1; i < pts.length; i++) {
      const cur = pts[i];
      const prev = pts[i - 1];
      if (!cur || !prev) continue;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const len = Math.hypot(dx, dy);
      if (len === 0) continue;
      total += len;
      samples.push({ point: cur, tangent: { x: dx / len, y: dy / len }, length: total });
    }
  }
  return { samples, total };
}
function sampleAt(samples: PathSample[], distance: number): PathSample | null {
  if (samples.length === 0) return null;
  const lastSample = samples[samples.length - 1];
  if (!lastSample) return null;
  const clamped = Math.max(0, Math.min(distance, lastSample.length));
  const found = samples.find((s) => s.length >= clamped) ?? lastSample;
  const back = found.length - clamped;
  return {
    point: { x: found.point.x - found.tangent.x * back, y: found.point.y - found.tangent.y * back },
    tangent: found.tangent,
    length: clamped,
  };
}
/**
 * Place shaped glyphs along a path. Returns glyph subpaths in em units
 * relative to the text node origin (the storage convention), so the normal
 * renderer draws them. Effects: rainbow (rotate to tangent), skew (shear by
 * tangent), ribbon (rotate + vertical squash on curves), stair (upright,
 * stepped), gravity (upright, hanging below path).
 */
export function placeGlyphsOnPath(
  glyphs: ShapedGlyph[],
  pathSubpaths: Subpath[],
  opts: {
    origin: Vec;
    fontSize: number;
    effect?: TypeOnPathEffect | undefined;
    flip?: boolean | undefined;
    startOffset?: number | undefined;
    spacing?: number | undefined; // extra points between glyphs
    align?: 'left' | 'center' | 'right' | undefined;
  },
): { subpaths: Subpath[]; overflow: number } {
  const { samples, total } = samplePath(pathSubpaths);
  const effect = opts.effect ?? 'rainbow';
  const spacing = opts.spacing ?? 0;
  const textWidth = glyphs.reduce((sum, g) => sum + g.advance * opts.fontSize + spacing, 0);
  let cursor = opts.startOffset ?? 0;
  if (opts.align === 'center') cursor += Math.max(0, (total - textWidth) / 2);
  if (opts.align === 'right') cursor += Math.max(0, total - textWidth);
  const out: Subpath[] = [];
  let overflow = 0;
  for (const glyph of glyphs) {
    const advancePts = glyph.advance * opts.fontSize;
    const centre = cursor + advancePts / 2;
    if (centre > total) overflow++;
    const sample = sampleAt(samples, centre);
    cursor += advancePts + spacing;
    if (!sample) continue;
    const angle = Math.atan2(sample.tangent.y, sample.tangent.x) + (opts.flip ? Math.PI : 0);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const transform = (p: Vec): Vec => {
      // glyph em, y-up → points, y-down, centred on advance
      let gx = (p.x - glyph.advance / 2) * opts.fontSize;
      let gy = -p.y * opts.fontSize;
      if (effect === 'stair' || effect === 'gravity') {
        // upright glyphs; gravity hangs below the path line
        const drop = effect === 'gravity' ? opts.fontSize * 0.1 : 0;
        return {
          x: (sample.point.x + gx - opts.origin.x) / opts.fontSize,
          y: -(sample.point.y + gy + drop - opts.origin.y) / opts.fontSize,
        };
      }
      if (effect === 'skew') gx += gy * Math.tan(Math.max(-0.6, Math.min(0.6, angle)));
      if (effect === 'ribbon') gy *= Math.max(0.35, Math.abs(cos));
      const rx = gx * cos - gy * sin;
      const ry = gx * sin + gy * cos;
      const side = opts.flip ? -1 : 1;
      return {
        x: (sample.point.x + rx - opts.origin.x) / opts.fontSize,
        y: -(sample.point.y + side * ry - opts.origin.y) / opts.fontSize,
      };
    };
    for (const sp of glyph.subpaths) {
      out.push({
        closed: sp.closed,
        anchors: sp.anchors.map((a) => ({
          point: transform(a.point),
          inHandle: a.inHandle ? transform(a.inHandle) : undefined,
          outHandle: a.outHandle ? transform(a.outHandle) : undefined,
          smooth: a.smooth,
        })),
      });
    }
  }
  return { subpaths: out, overflow };
}
