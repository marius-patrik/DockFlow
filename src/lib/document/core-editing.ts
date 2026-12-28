/**
 * §23 Core Editing Engine & Document Model: pure text-level machinery
 * shared by the WYSIWYG editor, Typst export and MCP surface.
 * Special characters, formatting-mark glyphs, AutoFormat-as-you-type,
 * smart tags, click-and-type, selection readout (mixed state), undo
 * stack semantics, Word-rule word count, bidi caret movement, IME
 * composition state and proofing squiggle classification.
 */

export const SPECIAL_CHARACTERS = [
  { id: 'softHyphen', char: '\u00AD', shortcut: 'Ctrl+-' },
  { id: 'nonBreakingHyphen', char: '\u2011', shortcut: 'Ctrl+Shift+-' },
  { id: 'nonBreakingSpace', char: '\u00A0', shortcut: 'Ctrl+Shift+Space' },
  { id: 'zeroWidthSpace', char: '\u200B', shortcut: '' },
  { id: 'zeroWidthJoiner', char: '\u200D', shortcut: '' },
  { id: 'zeroWidthNonJoiner', char: '\u200C', shortcut: '' },
  { id: 'emDash', char: '\u2014', shortcut: '' },
  { id: 'enDash', char: '\u2013', shortcut: '' },
  { id: 'ellipsis', char: '\u2026', shortcut: 'Ctrl+Alt+.' },
] as const;

/** Strip invisible editing characters for export/search normalisation. */
export function stripInvisibleCharacters(text: string): string {
  return text.replace(/\u00AD|\u200B|\u200C|\u200D|\uFEFF/g, '');
}

/** Formatting-mark glyph Word renders for each invisible character. */
export const FORMATTING_MARK_GLYPHS: Record<string, string> = {
  '\n': '¶',
  '\t': '→',
  ' ': '·',
  '\u00A0': '°',
  '\u00AD': '¬',
  '\u2011': '‑',
};

/** Render text with Word formatting marks (¶ → · °) for preview/tests. */
export function renderFormattingMarks(text: string): string {
  return [...text].map((char) => FORMATTING_MARK_GLYPHS[char] ?? char).join('');
}

const FRACTIONS: Record<string, string> = {
  '1/2': '½',
  '1/4': '¼',
  '3/4': '¾',
  '1/3': '⅓',
  '2/3': '⅔',
  '1/5': '⅕',
  '2/5': '⅖',
  '3/5': '⅗',
  '4/5': '⅘',
  '1/6': '⅙',
  '5/6': '⅚',
  '1/8': '⅛',
  '3/8': '⅜',
  '5/8': '⅝',
  '7/8': '⅞',
};
const SYMBOLS: Record<string, string> = {
  '(c)': '©',
  '(r)': '®',
  '(tm)': '™',
  '-->': '→',
  '<--': '←',
  '==>': '⇒',
  '...': '…',
  '+/-': '±',
  '!=': '≠',
  '<=': '≤',
  '>=': '≥',
};

export interface AutoFormatResult {
  text: string;
  kind:
    | 'fraction'
    | 'ordinal'
    | 'symbol'
    | 'hyperlink'
    | 'border'
    | 'table'
    | 'heading'
    | 'list'
    | 'none';
  level?: number;
}

/**
 * AutoFormat as you type, applied to the just-completed token/line:
 * fractions, ordinals (1st → 1ˢᵗ), symbol sequences, bare URLs/emails
 * as hyperlinks, ---/===/*** border lines, +---+ table skeletons and
 * markdown-style heading/list prefixes Word also recognises.
 */
export function autoFormatAsYouType(line: string): AutoFormatResult {
  const trimmed = line.trim();
  if (/^[-=_*~#]{3,}$/.test(trimmed)) return { text: '', kind: 'border' };
  if (/^\+[-=+]+\+$/.test(trimmed)) return { text: '', kind: 'table' };
  const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
  if (heading) return { text: heading[2] ?? '', kind: 'heading', level: heading[1]!.length };
  const list = /^([-*+]|\d+[.)])\s+(.*)$/.exec(trimmed);
  if (list) return { text: list[2] ?? '', kind: 'list' };
  let text = line;
  let kind: AutoFormatResult['kind'] = 'none';
  for (const [from, to] of Object.entries(FRACTIONS)) {
    if (text.includes(from)) {
      text = text.split(from).join(to);
      kind = 'fraction';
    }
  }
  for (const [from, to] of Object.entries(SYMBOLS)) {
    if (text.includes(from)) {
      text = text.split(from).join(to);
      kind = 'symbol';
    }
  }
  const ordinal = text.replace(
    /(\d)(st|nd|rd|th)\b/g,
    (_m, d: string, s: string) =>
      d +
      s
        .replace(/s/g, 'ˢ')
        .replace(/t/g, 'ᵗ')
        .replace(/n/g, 'ⁿ')
        .replace(/d/g, 'ᵈ')
        .replace(/r/g, 'ʳ')
        .replace(/h/g, 'ʰ'),
  );
  if (ordinal !== text) {
    text = ordinal;
    kind = 'ordinal';
  }
  if (/^(https?:\/\/|www\.)\S+$/.test(trimmed) || /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(trimmed)) {
    return { text: trimmed, kind: 'hyperlink' };
  }
  return { text, kind };
}

export interface SmartTag {
  kind: 'date' | 'email' | 'url' | 'phone' | 'address' | 'money';
  start: number;
  end: number;
  text: string;
  actions: string[];
}

/** Smart tags / actions on dates, names, addresses, money, contacts. */
export function detectSmartTags(text: string): SmartTag[] {
  const patterns: [SmartTag['kind'], RegExp, string[]][] = [
    [
      'date',
      /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4}\b/g,
      ['addToCalendar', 'scheduleMeeting'],
    ],
    ['email', /[\w.+-]+@[\w-]+\.[\w.]+/g, ['sendMail', 'addContact']],
    ['url', /https?:\/\/\S+|www\.\S+/g, ['openLink', 'addBookmark']],
    ['phone', /\+?\d[\d ]{7,}\d/g, ['call', 'addContact']],
    ['money', /[$€£]\s?\d[\d,]*(?:\.\d{2})?/g, ['convertCurrency', 'addToSheet']],
    [
      'address',
      /\b\d+ [A-Z][a-z]+ (?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln)\b/g,
      ['showMap', 'getDirections'],
    ],
  ];
  const tags: SmartTag[] = [];
  for (const [kind, regex, actions] of patterns) {
    for (const match of text.matchAll(regex)) {
      tags.push({
        kind,
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        actions,
      });
    }
  }
  return tags.sort((a, b) => a.start - b.start);
}

/**
 * Click-and-type: double-clicking empty page area sets alignment and
 * tab stops from the click's horizontal position (Word behaviour).
 */
export function clickAndType(xRatio: number): {
  alignment: 'left' | 'center' | 'right';
  tabStops: number[];
} {
  if (xRatio < 0.33) return { alignment: 'left', tabStops: [Math.round(xRatio * 100) / 100] };
  if (xRatio > 0.67) return { alignment: 'right', tabStops: [] };
  return { alignment: 'center', tabStops: [] };
}

export type SelectionValue<T> =
  { state: 'uniform'; value: T } | { state: 'mixed' } | { state: 'none' };

/** Selection formatting readout: ribbon value or mixed state. */
export function selectionReadout<T>(values: (T | undefined)[]): SelectionValue<T> {
  const present = values.filter((v): v is T => v !== undefined);
  if (!present.length) return { state: 'none' };
  return present.every((v) => v === present[0])
    ? { state: 'uniform', value: present[0]! }
    : { state: 'mixed' };
}

/** Undo stack: bounded depth, redo invalidated by any new edit. */
export class UndoStack<T> {
  private past: T[] = [];
  private future: T[] = [];
  constructor(private readonly depth = 100) {}
  push(state: T): void {
    this.past.push(state);
    if (this.past.length > this.depth) this.past.shift();
    this.future = [];
  }
  undo(current: T): T | null {
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(current);
    return previous;
  }
  redo(current: T): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(current);
    return next;
  }
  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
  get size(): number {
    return this.past.length;
  }
}

/**
 * Word count matching Word: hyphenated compounds count once, numbers
 * count as words, standalone punctuation does not, text-box/footnote
 * text included when supplied.
 */
export function wordCountWordRules(
  text: string,
  extra: { textBoxes?: string[]; footnotes?: string[] } = {},
): number {
  const all = [text, ...(extra.textBoxes ?? []), ...(extra.footnotes ?? [])].join('\n');
  return all.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

const RTL_RANGES = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
export function isRtlCharacter(char: string): boolean {
  return RTL_RANGES.test(char);
}

/**
 * Logical caret movement across bidirectional runs: visual left/right
 * maps to logical next/previous depending on the run at the caret.
 */
export function moveCaretBidi(text: string, offset: number, direction: 'left' | 'right'): number {
  const at = text[Math.min(offset, text.length - 1)] ?? '';
  const rtl = isRtlCharacter(at);
  const logical = direction === 'right' ? (rtl ? -1 : 1) : rtl ? 1 : -1;
  return Math.max(0, Math.min(text.length, offset + logical));
}

/** IME composition (CJK input) state machine. */
export class ImeComposition {
  private composing = false;
  private buffer = '';
  start(): void {
    this.composing = true;
    this.buffer = '';
  }
  update(data: string): string {
    if (this.composing) this.buffer = data;
    return this.buffer;
  }
  end(data?: string): string {
    const committed = data ?? this.buffer;
    this.composing = false;
    this.buffer = '';
    return committed;
  }
  get isComposing(): boolean {
    return this.composing;
  }
  get preview(): string {
    return this.buffer;
  }
}

export type SquiggleKind = 'spelling' | 'grammar' | 'style';
export const SQUIGGLE_STYLES: Record<SquiggleKind, { colour: string; style: string }> = {
  spelling: { colour: 'red', style: 'wavy' },
  grammar: { colour: 'blue', style: 'double-underline' },
  style: { colour: 'purple', style: 'dotted' },
};

/** Classify an inline proofing issue into Word's squiggle kinds. */
export function squiggleKind(category: string): SquiggleKind {
  if (/spell|typo|dictionary/i.test(category)) return 'spelling';
  if (/style|clarity|concise|formal/i.test(category)) return 'style';
  return 'grammar';
}
