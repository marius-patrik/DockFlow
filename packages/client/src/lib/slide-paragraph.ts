import type { SlideShape } from '@/lib/slide-model';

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

export interface ParagraphLine {
  index: number;
  text: string;
  level: number;
  /** Bullet char / number marker; empty when no list or blank line. */
  marker: string;
}

export const LINE_SPACING_PRESETS = [
  { id: 'single', label: 'Single', multiple: 1 },
  { id: 'one-half', label: '1.5 lines', multiple: 1.5 },
  { id: 'double', label: 'Double', multiple: 2 },
] as const;

export interface RulerTick {
  posIn: number;
  major: boolean;
  label?: string;
}

export const LEADER_CHARS = { none: ' ', dot: '.', dash: '-', underscore: '_' } as const;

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

export interface SourceParagraph {
  text: string;
  level: number;
}
