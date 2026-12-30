import { parseA1Range } from './parse-a1-range';
import type { SheetWorkbook } from './sheet-model';

/**
 * Insert > Symbols engine (.agents/notes/requirements/sheet-links-symbols.md):
 * searchable symbol/emoji catalogue grouped by subset, recently used
 * tracking on the workbook, insert into a cell. Pure over
 * SheetWorkbook; procedures run it server-side.
 */

export interface SheetSymbol {
  char: string;
  name: string;
  subset: string;
  /** Unicode code point label, e.g. U+00A9. */
  code: string;
}

const SUBSETS: Record<string, [string, string][]> = {
  currency: [
    ['€', 'Euro sign'],
    ['£', 'Pound sign'],
    ['¥', 'Yen sign'],
    ['¢', 'Cent sign'],
    ['₹', 'Indian rupee sign'],
    ['₽', 'Ruble sign'],
    ['₩', 'Won sign'],
    ['₿', 'Bitcoin sign'],
  ],
  legal: [
    ['©', 'Copyright sign'],
    ['®', 'Registered sign'],
    ['™', 'Trade mark sign'],
    ['§', 'Section sign'],
    ['¶', 'Pilcrow sign'],
    ['†', 'Dagger'],
    ['‡', 'Double dagger'],
    ['°', 'Degree sign'],
    ['№', 'Numero sign'],
  ],
  math: [
    ['±', 'Plus-minus sign'],
    ['×', 'Multiplication sign'],
    ['÷', 'Division sign'],
    ['≠', 'Not equal to'],
    ['≤', 'Less-than or equal to'],
    ['≥', 'Greater-than or equal to'],
    ['≈', 'Almost equal to'],
    ['∞', 'Infinity'],
    ['√', 'Square root'],
    ['∑', 'N-ary summation'],
    ['∏', 'N-ary product'],
    ['∫', 'Integral'],
    ['π', 'Greek small letter pi'],
    ['Δ', 'Greek capital letter delta'],
    ['Ω', 'Greek capital letter omega'],
    ['α', 'Greek small letter alpha'],
    ['β', 'Greek small letter beta'],
    ['λ', 'Greek small letter lambda'],
    ['µ', 'Micro sign'],
    ['¼', 'Vulgar fraction one quarter'],
    ['½', 'Vulgar fraction one half'],
    ['¾', 'Vulgar fraction three quarters'],
  ],
  arrows: [
    ['←', 'Leftwards arrow'],
    ['→', 'Rightwards arrow'],
    ['↑', 'Upwards arrow'],
    ['↓', 'Downwards arrow'],
    ['↔', 'Left right arrow'],
    ['⇒', 'Rightwards double arrow'],
    ['⇐', 'Leftwards double arrow'],
    ['↺', 'Anticlockwise open circle arrow'],
    ['↻', 'Clockwise open circle arrow'],
  ],
  punctuation: [
    ['–', 'En dash'],
    ['—', 'Em dash'],
    ['…', 'Horizontal ellipsis'],
    ['•', 'Bullet'],
    ['·', 'Middle dot'],
    ['«', 'Left-pointing double angle quotation mark'],
    ['»', 'Right-pointing double angle quotation mark'],
    ['“', 'Left double quotation mark'],
    ['”', 'Right double quotation mark'],
    ['‘', 'Left single quotation mark'],
    ['’', 'Right single quotation mark'],
    ['¡', 'Inverted exclamation mark'],
    ['¿', 'Inverted question mark'],
  ],
  misc: [
    ['★', 'Black star'],
    ['☆', 'White star'],
    ['✓', 'Check mark'],
    ['✔', 'Heavy check mark'],
    ['✗', 'Ballot X'],
    ['♥', 'Black heart suit'],
    ['♠', 'Black spade suit'],
    ['♣', 'Black club suit'],
    ['♦', 'Black diamond suit'],
    ['☀', 'Black sun with rays'],
    ['☁', 'Cloud'],
    ['☂', 'Umbrella'],
    ['⚠', 'Warning sign'],
    ['⌘', 'Place of interest sign'],
    ['⌥', 'Option key'],
    ['⇧', 'Upwards white arrow'],
    ['⏎', 'Return symbol'],
  ],
  emoji: [
    ['😀', 'Grinning face'],
    ['😂', 'Face with tears of joy'],
    ['🙂', 'Slightly smiling face'],
    ['😉', 'Winking face'],
    ['🤔', 'Thinking face'],
    ['👍', 'Thumbs up'],
    ['👎', 'Thumbs down'],
    ['👏', 'Clapping hands'],
    ['🙏', 'Folded hands'],
    ['🔥', 'Fire'],
    ['🎉', 'Party popper'],
    ['🚀', 'Rocket'],
    ['💡', 'Light bulb'],
    ['📌', 'Pushpin'],
    ['📊', 'Bar chart'],
    ['📈', 'Chart increasing'],
    ['✅', 'Check mark button'],
    ['❌', 'Cross mark'],
    ['⭐', 'Star'],
    ['❤️', 'Red heart'],
  ],
};

export const SHEET_SYMBOL_SUBSETS = Object.keys(SUBSETS);

function codeOf(char: string): string {
  const point = char.codePointAt(0) ?? 0;
  return `U+${point.toString(16).toUpperCase().padStart(4, '0')}`;
}

export const SHEET_SYMBOLS: SheetSymbol[] = Object.entries(SUBSETS).flatMap(([subset, entries]) =>
  entries.map(([char, name]) => ({ char, name, subset, code: codeOf(char) })),
);

/** Search by name, subset, character or code point (e.g. U+00A9). */
export function searchSymbols(
  input: { query?: string | undefined; subset?: string | undefined } = {},
): {
  symbols: SheetSymbol[];
  subsets: string[];
} {
  const query = input.query?.trim().toLowerCase();
  const symbols = SHEET_SYMBOLS.filter((symbol) => {
    if (input.subset && symbol.subset !== input.subset) return false;
    if (!query) return true;
    return (
      symbol.name.toLowerCase().includes(query) ||
      symbol.subset.includes(query) ||
      symbol.char === input.query?.trim() ||
      symbol.code.toLowerCase() === query ||
      symbol.code.toLowerCase().replace('u+', '') === query.replace(/^u\+/, '')
    );
  });
  return { symbols, subsets: SHEET_SYMBOL_SUBSETS };
}

const MAX_RECENT_SYMBOLS = 24;

/**
 * Insert a symbol into a cell (append to existing text by default,
 * Excel inserts at the cursor; the sidebar appends), and record it
 * as most-recently-used on the workbook.
 */
export function insertSymbol(
  workbook: SheetWorkbook,
  input: {
    sheetName?: string | undefined;
    cell: string;
    symbol: string;
    mode?: 'append' | 'replace' | undefined;
  },
): { workbook: SheetWorkbook; value: string; recentSymbols: string[] } {
  const symbol = input.symbol;
  if (!symbol || [...symbol].length > 4) throw new Error(`Invalid symbol: ${symbol}`);
  const range = parseA1Range(input.cell);
  if (!range || range.startRow !== range.endRow || range.startColumn !== range.endColumn) {
    throw new Error(`Invalid cell: ${input.cell}`);
  }
  const next = structuredClone(workbook);
  const sheet =
    (input.sheetName &&
      Object.values(next.sheets).find(
        (s) => s.name.toLowerCase() === input.sheetName?.toLowerCase(),
      )) ||
    next.sheets[next.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  sheet.cellData[String(range.startRow)] ??= {};
  const row = sheet.cellData[String(range.startRow)] as Record<
    string,
    { v?: string | number | boolean | null; t?: number; f?: string }
  >;
  const cell = row[String(range.startColumn)] ?? {};
  if (cell.f) throw new Error('Cannot insert a symbol into a formula cell');
  const existing = typeof cell.v === 'string' ? cell.v : cell.v == null ? '' : String(cell.v);
  const value = input.mode === 'replace' ? symbol : existing + symbol;
  row[String(range.startColumn)] = { ...cell, v: value, t: 1 };
  next.recentSymbols = [symbol, ...(next.recentSymbols ?? []).filter((s) => s !== symbol)].slice(
    0,
    MAX_RECENT_SYMBOLS,
  );
  return { workbook: next, value, recentSymbols: next.recentSymbols };
}
