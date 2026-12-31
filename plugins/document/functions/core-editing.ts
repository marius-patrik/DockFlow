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

/** Formatting-mark glyph Word renders for each invisible character. */
export const FORMATTING_MARK_GLYPHS: Record<string, string> = {
  '\n': '¶',
  '\t': '→',
  ' ': '·',
  '\u00A0': '°',
  '\u00AD': '¬',
  '\u2011': '‑',
};

export const FRACTIONS: Record<string, string> = {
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

export const SYMBOLS: Record<string, string> = {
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

export interface SmartTag {
  kind: 'date' | 'email' | 'url' | 'phone' | 'address' | 'money';
  start: number;
  end: number;
  text: string;
  actions: string[];
}

export type SelectionValue<T> =
  { state: 'uniform'; value: T } | { state: 'mixed' } | { state: 'none' };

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

export const RTL_RANGES = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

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
export { autoFormatAsYouType } from './auto-format-as-you-type';
export { detectSmartTags } from './detect-smart-tags';
export { renderFormattingMarks } from './render-formatting-marks';
export { wordCountWordRules } from './word-count-word-rules';
