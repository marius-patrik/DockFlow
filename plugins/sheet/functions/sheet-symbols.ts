import { parseA1Range } from './parse-a1-range';
import type { SheetWorkbook } from './sheet-model';

/**
 * Insert > Symbols engine (.agents/requirements/sheet-links-symbols.md):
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

function codeOf(char: string): string {
  return `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;
}

export const SHEET_SYMBOL_SUBSETS = Object.keys(SUBSETS);

export const SHEET_SYMBOLS: SheetSymbol[] = Object.entries(SUBSETS).flatMap(([subset, entries]) =>
  entries.map(([char, name]) => ({ char, name, subset, code: codeOf(char) })),
);

export const MAX_RECENT_SYMBOLS = 24;
