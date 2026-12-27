/**
 * Word Insert > Symbols engine (parity §3 Symbols): symbol fonts and
 * Unicode subsets, special characters, emoji picker data, recently
 * used symbols, AutoCorrect assignment, equation gallery with linear
 * source → Unicode preview / Typst math conversion, and ink-equation
 * template recognition. Pure data + text logic; no DOM.
 * Contract: docs/plans/document-symbols.md.
 */
import type { AutoCorrectOptions } from './autocorrect';

export interface SymbolFont {
  id: string;
  label: string;
  /** CSS font-family stack for the picker grid and inserted run. */
  family: string;
  /** Subsets this font offers; null = every subset. */
  subsets: string[] | null;
}

export const SYMBOL_FONTS: SymbolFont[] = [
  { id: 'normal', label: 'Normal text', family: 'inherit', subsets: null },
  { id: 'serif', label: 'Serif', family: 'Georgia, "Times New Roman", serif', subsets: null },
  {
    id: 'symbol',
    label: 'Symbol',
    family: 'Symbol, "STIX Two Math", serif',
    subsets: ['greek', 'math', 'arrows', 'letterlike'],
  },
  {
    id: 'wingdings',
    label: 'Wingdings',
    family: 'Wingdings, "Segoe UI Symbol", sans-serif',
    subsets: ['dingbats', 'geometric', 'misc'],
  },
  {
    id: 'emoji',
    label: 'Emoji',
    family: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif',
    subsets: ['misc', 'dingbats'],
  },
];

export interface SymbolSubset {
  id: string;
  label: string;
}

export const SYMBOL_SUBSETS: SymbolSubset[] = [
  { id: 'latin1', label: 'Latin-1 Supplement' },
  { id: 'latin-ext-a', label: 'Latin Extended-A' },
  { id: 'greek', label: 'Greek' },
  { id: 'cyrillic', label: 'Cyrillic' },
  { id: 'punctuation', label: 'General Punctuation' },
  { id: 'currency', label: 'Currency Symbols' },
  { id: 'letterlike', label: 'Letterlike Symbols' },
  { id: 'arrows', label: 'Arrows' },
  { id: 'math', label: 'Mathematical Operators' },
  { id: 'technical', label: 'Miscellaneous Technical' },
  { id: 'geometric', label: 'Geometric Shapes' },
  { id: 'misc', label: 'Miscellaneous Symbols' },
  { id: 'dingbats', label: 'Dingbats' },
];

export interface SymbolEntry {
  char: string;
  codepoint: number;
  /** `U+00A9` form. */
  code: string;
  name: string;
  subset: string;
}

/** Curated names for common glyphs; the rest read as their code. */
const SYMBOL_NAMES: Record<string, string> = {
  '©': 'Copyright sign',
  '®': 'Registered sign',
  '™': 'Trade mark sign',
  '§': 'Section sign',
  '¶': 'Pilcrow sign',
  '†': 'Dagger',
  '‡': 'Double dagger',
  '•': 'Bullet',
  '…': 'Horizontal ellipsis',
  '—': 'Em dash',
  '–': 'En dash',
  '‘': 'Left single quotation mark',
  '’': 'Right single quotation mark',
  '“': 'Left double quotation mark',
  '”': 'Right double quotation mark',
  '«': 'Left-pointing double angle quotation mark',
  '»': 'Right-pointing double angle quotation mark',
  '€': 'Euro sign',
  '£': 'Pound sign',
  '¥': 'Yen sign',
  '¢': 'Cent sign',
  '₹': 'Indian rupee sign',
  '₽': 'Ruble sign',
  '°': 'Degree sign',
  '±': 'Plus-minus sign',
  '×': 'Multiplication sign',
  '÷': 'Division sign',
  '¼': 'Vulgar fraction one quarter',
  '½': 'Vulgar fraction one half',
  '¾': 'Vulgar fraction three quarters',
  '¡': 'Inverted exclamation mark',
  '¿': 'Inverted question mark',
  ß: 'Latin small letter sharp s',
  α: 'Greek small letter alpha',
  β: 'Greek small letter beta',
  γ: 'Greek small letter gamma',
  δ: 'Greek small letter delta',
  ε: 'Greek small letter epsilon',
  θ: 'Greek small letter theta',
  λ: 'Greek small letter lambda',
  μ: 'Greek small letter mu',
  π: 'Greek small letter pi',
  σ: 'Greek small letter sigma',
  τ: 'Greek small letter tau',
  φ: 'Greek small letter phi',
  ω: 'Greek small letter omega',
  Δ: 'Greek capital letter delta',
  Σ: 'Greek capital letter sigma',
  Ω: 'Greek capital letter omega',
  '∀': 'For all',
  '∃': 'There exists',
  '∅': 'Empty set',
  '∈': 'Element of',
  '∉': 'Not an element of',
  '∏': 'N-ary product',
  '∑': 'N-ary summation',
  '−': 'Minus sign',
  '√': 'Square root',
  '∞': 'Infinity',
  '∫': 'Integral',
  '≈': 'Almost equal to',
  '≠': 'Not equal to',
  '≤': 'Less-than or equal to',
  '≥': 'Greater-than or equal to',
  '←': 'Leftwards arrow',
  '↑': 'Upwards arrow',
  '→': 'Rightwards arrow',
  '↓': 'Downwards arrow',
  '↔': 'Left right arrow',
  '⇒': 'Rightwards double arrow',
  '⇔': 'Left right double arrow',
  '★': 'Black star',
  '☆': 'White star',
  '♥': 'Black heart suit',
  '♦': 'Black diamond suit',
  '♣': 'Black club suit',
  '♠': 'Black spade suit',
  '✓': 'Check mark',
  '✔': 'Heavy check mark',
  '✗': 'Ballot X',
  '✘': 'Heavy ballot X',
  '☀': 'Black sun with rays',
  '☁': 'Cloud',
  '☂': 'Umbrella',
  '☃': 'Snowman',
  '☎': 'Black telephone',
  '✉': 'Envelope',
  '✂': 'Black scissors',
  '✈': 'Airplane',
  '⌘': 'Place of interest sign (command)',
  '⌥': 'Option key',
  '⌫': 'Erase to the left',
  '⏎': 'Return symbol',
  '■': 'Black square',
  '□': 'White square',
  '▲': 'Black up-pointing triangle',
  '▼': 'Black down-pointing triangle',
  '●': 'Black circle',
  '○': 'White circle',
  '◆': 'Black diamond',
  '◇': 'White diamond',
  ℮: 'Estimated symbol',
  '№': 'Numero sign',
  ℓ: 'Script small l',
  ℕ: 'Double-struck capital N',
  ℚ: 'Double-struck capital Q',
  ℝ: 'Double-struck capital R',
  ℤ: 'Double-struck capital Z',
};

function rangeChars(from: number, to: number, exclude: number[] = []): string[] {
  const chars: string[] = [];
  for (let cp = from; cp <= to; cp += 1) {
    if (!exclude.includes(cp)) chars.push(String.fromCodePoint(cp));
  }
  return chars;
}

const SUBSET_CHARS: Record<string, string[]> = {
  latin1: rangeChars(0xa1, 0xff, [0xad]),
  'latin-ext-a': rangeChars(0x100, 0x17f),
  greek: rangeChars(0x391, 0x3c9, [0x3a2]),
  cyrillic: ['Ё', ...rangeChars(0x410, 0x44f), 'ё'],
  punctuation: [...'–—‘’‚“”„†‡•…‰‹›⁄⁂⁃⁎⁑⁒⁓⁔⁕⁖⁗⁘⁙⁚⁛⁜⁝⁞'],
  currency: [...'¢£¤¥€₹₽₩₺₴₪₫₱₡₢₣₤₥₦₧₨₩₪₫₭₮₯₰₱₲₳₴₵₶₷₸₹₺₻₼₽₾₿'],
  letterlike: [...'℀℁ℂ℃℄℅℆ℇ℈℉ℊℋℌℍℎℏℐℑℒℓ℔ℕ№℗ℙℚℛℜℝ℞℟℠℡™℣ℤ℥ΩKÅℬℭ℮ℯℰℱℲℳℴℹ℺℻ℼℽℾℿ'],
  arrows: rangeChars(0x2190, 0x21ff),
  math: rangeChars(0x2200, 0x22ff),
  technical: [
    ...'⌂⌘⌥⌦⌫⌬⌭⌮⌯⌰⌱⌲⌳⌴⌵⌶⌷⌸⌹⌺⌻⌼⌽⌾⌿⍀⍁⍂⍃⍄⍅⍆⍇⍈⍉⍊⍋⍌⍍⍎⍏⍐⍑⍒⍓⍔⍕⍖⍗⍘⍙⍚⍛⍜⍝⍞⍟⍠⍡⍢⍣⍤⍥⍦⍧⍨⍩⍪⍫⍬⍭⍮⍯⍰⍱⍲⍳⍴⍵⍶⍷⍸⍹⍺⍻⍼⍽⍾⍿⏀⏁⏂⏃⏄⏅⏆⏇⏈⏉⏊⏋⏌⏍⏎⏏⏐⏑⏒⏓⏔⏕⏖⏗⏘⏙⏚⏛⏜⏝⏞⏟⏠⏡⏢⏣⏤⏥⏦⏧⏨⏩⏪⏫⏬⏭⏮⏯⏰⏱⏲⏳⏴⏵⏶⏷⏸⏹⏺⏻⏼⏽⏾⏿',
  ],
  geometric: rangeChars(0x25a0, 0x25ff),
  misc: rangeChars(0x2600, 0x26ff),
  dingbats: rangeChars(0x2700, 0x27bf),
};

let catalogueCache: SymbolEntry[] | null = null;

export function symbolCatalogue(): SymbolEntry[] {
  if (catalogueCache) return catalogueCache;
  const entries: SymbolEntry[] = [];
  for (const subset of SYMBOL_SUBSETS) {
    const seen = new Set<string>();
    for (const char of SUBSET_CHARS[subset.id] ?? []) {
      if (seen.has(char)) continue;
      seen.add(char);
      const codepoint = char.codePointAt(0) ?? 0;
      const code = `U+${codepoint.toString(16).toUpperCase().padStart(4, '0')}`;
      entries.push({
        char,
        codepoint,
        code,
        name: SYMBOL_NAMES[char] ?? `${subset.label} ${code}`,
        subset: subset.id,
      });
    }
  }
  catalogueCache = entries;
  return entries;
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function searchSymbols(
  query: string,
  options: { font?: string; subset?: string } = {},
): SymbolEntry[] {
  const font = SYMBOL_FONTS.find((entry) => entry.id === options.font);
  const allowed = font?.subsets ?? null;
  const needle = fold(query.trim());
  const hex = needle.replace(/^u\+/, '').replace(/^0x/, '');
  return symbolCatalogue().filter((entry) => {
    if (allowed && !allowed.includes(entry.subset)) return false;
    if (options.subset && entry.subset !== options.subset) return false;
    if (!needle) return true;
    if (entry.char === query.trim()) return true;
    if (/^[0-9a-f]{2,6}$/.test(hex) && entry.code.toLowerCase() === `u+${hex.padStart(4, '0')}`)
      return true;
    return fold(entry.name).includes(needle);
  });
}

export interface SpecialCharacter {
  char: string;
  name: string;
  /** Word keyboard shortcut label. */
  shortcut: string;
  /** AutoCorrect sequence that produces it, when Word defines one. */
  autoCorrect: string | null;
}

export const SPECIAL_CHARACTERS: SpecialCharacter[] = [
  { char: '—', name: 'Em dash', shortcut: 'Alt+Ctrl+Num -', autoCorrect: '--' },
  { char: '–', name: 'En dash', shortcut: 'Ctrl+Num -', autoCorrect: null },
  { char: '­', name: 'Optional hyphen', shortcut: 'Ctrl+-', autoCorrect: null },
  { char: '‑', name: 'Nonbreaking hyphen', shortcut: 'Ctrl+Shift+-', autoCorrect: null },
  { char: ' ', name: 'Nonbreaking space', shortcut: 'Ctrl+Shift+Space', autoCorrect: null },
  { char: '©', name: 'Copyright', shortcut: 'Alt+Ctrl+C', autoCorrect: '(c)' },
  { char: '®', name: 'Registered trademark', shortcut: 'Alt+Ctrl+R', autoCorrect: '(r)' },
  { char: '™', name: 'Trademark', shortcut: 'Alt+Ctrl+T', autoCorrect: '(tm)' },
  { char: '…', name: 'Ellipsis', shortcut: 'Alt+Ctrl+.', autoCorrect: '...' },
  { char: '‘', name: 'Single opening quote', shortcut: 'Ctrl+` `', autoCorrect: null },
  { char: '’', name: 'Single closing quote', shortcut: "Ctrl+' '", autoCorrect: null },
  { char: '“', name: 'Double opening quote', shortcut: 'Ctrl+` "', autoCorrect: null },
  { char: '”', name: 'Double closing quote', shortcut: 'Ctrl+\' "', autoCorrect: null },
  { char: '§', name: 'Section', shortcut: 'Alt+0167', autoCorrect: '(p)' },
  { char: '¶', name: 'Paragraph', shortcut: 'Alt+0182', autoCorrect: null },
  { char: '†', name: 'Dagger', shortcut: 'Alt+0134', autoCorrect: null },
  { char: '‡', name: 'Double dagger', shortcut: 'Alt+0135', autoCorrect: null },
  { char: '•', name: 'Bullet', shortcut: 'Alt+0149', autoCorrect: null },
  { char: '°', name: 'Degree', shortcut: 'Alt+0176', autoCorrect: null },
  { char: '±', name: 'Plus/minus', shortcut: 'Alt+0177', autoCorrect: '+-' },
  { char: '×', name: 'Multiplication', shortcut: 'Alt+0215', autoCorrect: null },
  { char: '÷', name: 'Division', shortcut: 'Alt+0247', autoCorrect: null },
  { char: '€', name: 'Euro', shortcut: 'Alt+Ctrl+E', autoCorrect: null },
  { char: '£', name: 'Pound', shortcut: 'Alt+0163', autoCorrect: null },
  { char: '¥', name: 'Yen', shortcut: 'Alt+0165', autoCorrect: null },
  { char: '¢', name: 'Cent', shortcut: 'Alt+0162', autoCorrect: null },
  { char: '¼', name: 'One quarter', shortcut: 'Alt+0188', autoCorrect: '1/4' },
  { char: '½', name: 'One half', shortcut: 'Alt+0189', autoCorrect: '1/2' },
  { char: '¾', name: 'Three quarters', shortcut: 'Alt+0190', autoCorrect: '3/4' },
  { char: '¡', name: 'Inverted exclamation', shortcut: 'Alt+Ctrl+Shift+!', autoCorrect: null },
  { char: '¿', name: 'Inverted question', shortcut: 'Alt+Ctrl+Shift+?', autoCorrect: null },
  { char: '←', name: 'Left arrow', shortcut: 'Alt+8592', autoCorrect: '<--' },
  { char: '→', name: 'Right arrow', shortcut: 'Alt+8594', autoCorrect: '-->' },
  { char: '↔', name: 'Left-right arrow', shortcut: 'Alt+8596', autoCorrect: '<->' },
  { char: '⇒', name: 'Double right arrow', shortcut: 'Alt+8658', autoCorrect: '==>' },
];

export interface EmojiCategory {
  id: string;
  label: string;
  emoji: Array<{ char: string; name: string }>;
}

const emojiList = (pairs: Array<[string, string]>) => pairs.map(([char, name]) => ({ char, name }));

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys & emotion',
    emoji: emojiList([
      ['😀', 'Grinning face'],
      ['😄', 'Grinning face with smiling eyes'],
      ['😁', 'Beaming face'],
      ['😂', 'Face with tears of joy'],
      ['🤣', 'Rolling on the floor laughing'],
      ['😊', 'Smiling face with smiling eyes'],
      ['😍', 'Smiling face with heart-eyes'],
      ['😘', 'Face blowing a kiss'],
      ['😎', 'Smiling face with sunglasses'],
      ['🤔', 'Thinking face'],
      ['😐', 'Neutral face'],
      ['🙄', 'Face with rolling eyes'],
      ['😴', 'Sleepy face'],
      ['😷', 'Face with medical mask'],
      ['🤯', 'Exploding head'],
      ['🥳', 'Partying face'],
      ['😢', 'Crying face'],
      ['😭', 'Loudly crying face'],
      ['😱', 'Face screaming in fear'],
      ['😡', 'Pouting face'],
      ['❤️', 'Red heart'],
      ['🧡', 'Orange heart'],
      ['💛', 'Yellow heart'],
      ['💚', 'Green heart'],
      ['💙', 'Blue heart'],
      ['💜', 'Purple heart'],
      ['🖤', 'Black heart'],
      ['💯', 'Hundred points'],
      ['💢', 'Anger symbol'],
      ['💤', 'Zzz'],
    ]),
  },
  {
    id: 'people',
    label: 'People & body',
    emoji: emojiList([
      ['👍', 'Thumbs up'],
      ['👎', 'Thumbs down'],
      ['👏', 'Clapping hands'],
      ['🙌', 'Raising hands'],
      ['🙏', 'Folded hands'],
      ['🤝', 'Handshake'],
      ['✌️', 'Victory hand'],
      ['🤞', 'Crossed fingers'],
      ['👌', 'OK hand'],
      ['👀', 'Eyes'],
      ['🧠', 'Brain'],
      ['💪', 'Flexed biceps'],
      ['👋', 'Waving hand'],
      ['✋', 'Raised hand'],
      ['☝️', 'Index pointing up'],
      ['👉', 'Index pointing right'],
      ['👈', 'Index pointing left'],
      ['👆', 'Index pointing up (backhand)'],
      ['👇', 'Index pointing down'],
      ['🖖', 'Vulcan salute'],
    ]),
  },
  {
    id: 'animals',
    label: 'Animals & nature',
    emoji: emojiList([
      ['🐶', 'Dog face'],
      ['🐱', 'Cat face'],
      ['🐭', 'Mouse face'],
      ['🐰', 'Rabbit face'],
      ['🦊', 'Fox'],
      ['🐻', 'Bear'],
      ['🐼', 'Panda'],
      ['🐨', 'Koala'],
      ['🐯', 'Tiger face'],
      ['🦁', 'Lion'],
      ['🐮', 'Cow face'],
      ['🐷', 'Pig face'],
      ['🐸', 'Frog'],
      ['🐵', 'Monkey face'],
      ['🐔', 'Chicken'],
      ['🐧', 'Penguin'],
      ['🦉', 'Owl'],
      ['🦋', 'Butterfly'],
      ['🌸', 'Cherry blossom'],
      ['🌻', 'Sunflower'],
      ['🌲', 'Evergreen tree'],
      ['🍀', 'Four leaf clover'],
      ['🌍', 'Globe showing Europe-Africa'],
      ['⭐', 'Star'],
      ['🌙', 'Crescent moon'],
      ['☀️', 'Sun'],
      ['🔥', 'Fire'],
      ['💧', 'Droplet'],
      ['❄️', 'Snowflake'],
      ['⚡', 'High voltage'],
    ]),
  },
  {
    id: 'food',
    label: 'Food & drink',
    emoji: emojiList([
      ['🍎', 'Red apple'],
      ['🍐', 'Pear'],
      ['🍊', 'Tangerine'],
      ['🍋', 'Lemon'],
      ['🍌', 'Banana'],
      ['🍉', 'Watermelon'],
      ['🍇', 'Grapes'],
      ['🍓', 'Strawberry'],
      ['🍒', 'Cherries'],
      ['🍑', 'Peach'],
      ['🥑', 'Avocado'],
      ['🍅', 'Tomato'],
      ['🥕', 'Carrot'],
      ['🌽', 'Ear of corn'],
      ['🍞', 'Bread'],
      ['🧀', 'Cheese wedge'],
      ['🍕', 'Pizza'],
      ['🍔', 'Hamburger'],
      ['🍟', 'French fries'],
      ['🍰', 'Shortcake'],
      ['🍫', 'Chocolate bar'],
      ['☕', 'Hot beverage'],
      ['🍵', 'Teacup without handle'],
      ['🍺', 'Beer mug'],
      ['🍷', 'Wine glass'],
    ]),
  },
  {
    id: 'travel',
    label: 'Travel & places',
    emoji: emojiList([
      ['🚗', 'Automobile'],
      ['🚕', 'Taxi'],
      ['🚌', 'Bus'],
      ['🚂', 'Locomotive'],
      ['✈️', 'Airplane'],
      ['🚀', 'Rocket'],
      ['🚁', 'Helicopter'],
      ['⛵', 'Sailboat'],
      ['🏠', 'House'],
      ['🏢', 'Office building'],
      ['🏥', 'Hospital'],
      ['🏫', 'School'],
      ['⛪', 'Church'],
      ['🗼', 'Tokyo tower'],
      ['🗽', 'Statue of Liberty'],
      ['⛰️', 'Mountain'],
      ['🏖️', 'Beach with umbrella'],
      ['🌉', 'Bridge at night'],
      ['🧭', 'Compass'],
      ['🗺️', 'World map'],
    ]),
  },
  {
    id: 'objects',
    label: 'Objects',
    emoji: emojiList([
      ['⌚', 'Watch'],
      ['📱', 'Mobile phone'],
      ['💻', 'Laptop'],
      ['⌨️', 'Keyboard'],
      ['🖥️', 'Desktop computer'],
      ['🖨️', 'Printer'],
      ['📷', 'Camera'],
      ['🎥', 'Movie camera'],
      ['📺', 'Television'],
      ['📚', 'Books'],
      ['📖', 'Open book'],
      ['✏️', 'Pencil'],
      ['🖊️', 'Pen'],
      ['📎', 'Paperclip'],
      ['✂️', 'Scissors'],
      ['🔒', 'Locked'],
      ['🔑', 'Key'],
      ['🔨', 'Hammer'],
      ['⚙️', 'Gear'],
      ['💡', 'Light bulb'],
      ['🔍', 'Magnifying glass'],
      ['💰', 'Money bag'],
      ['💳', 'Credit card'],
      ['🎁', 'Wrapped gift'],
      ['🎈', 'Balloon'],
      ['🎉', 'Party popper'],
      ['🏆', 'Trophy'],
      ['⚽', 'Soccer ball'],
      ['🎵', 'Musical note'],
      ['🎸', 'Guitar'],
    ]),
  },
  {
    id: 'symbols',
    label: 'Symbols',
    emoji: emojiList([
      ['✅', 'Check mark button'],
      ['❌', 'Cross mark'],
      ['❓', 'Red question mark'],
      ['❗', 'Red exclamation mark'],
      ['⚠️', 'Warning'],
      ['🚫', 'Prohibited'],
      ['♻️', 'Recycling symbol'],
      ['✔️', 'Check mark'],
      ['➕', 'Plus'],
      ['➖', 'Minus'],
      ['➗', 'Divide'],
      ['✖️', 'Multiply'],
      ['♾️', 'Infinity'],
      ['©️', 'Copyright'],
      ['®️', 'Registered'],
      ['™️', 'Trade mark'],
      ['🔴', 'Red circle'],
      ['🟠', 'Orange circle'],
      ['🟡', 'Yellow circle'],
      ['🟢', 'Green circle'],
      ['🔵', 'Blue circle'],
      ['🟣', 'Purple circle'],
      ['⬛', 'Black large square'],
      ['⬜', 'White large square'],
      ['🔺', 'Red triangle pointed up'],
      ['🔻', 'Red triangle pointed down'],
    ]),
  },
];

export function searchEmoji(
  query: string,
): Array<{ char: string; name: string; category: string }> {
  const needle = fold(query.trim());
  const out: Array<{ char: string; name: string; category: string }> = [];
  for (const category of EMOJI_CATEGORIES) {
    for (const entry of category.emoji) {
      if (!needle || fold(entry.name).includes(needle) || entry.char === query.trim()) {
        out.push({ ...entry, category: category.id });
      }
    }
  }
  return out;
}

export const RECENT_SYMBOL_LIMIT = 24;

export function normalizeRecentSymbols(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || !entry || [...entry].length > 4) continue;
    if (seen.has(entry)) continue;
    seen.add(entry);
    out.push(entry);
    if (out.length >= RECENT_SYMBOL_LIMIT) break;
  }
  return out;
}

export function pushRecentSymbol(recent: string[], char: string): string[] {
  return normalizeRecentSymbols([char, ...recent]);
}

/**
 * Word's "AutoCorrect:" field in the Symbol dialog: assign a typed
 * sequence to a symbol through the existing replacements store.
 */
export function assignSymbolAutoCorrect(
  options: AutoCorrectOptions,
  sequence: string,
  char: string,
): { ok: true; options: AutoCorrectOptions } | { ok: false; error: string } {
  const key = sequence.trim();
  if (!key) return { ok: false, error: 'Enter the text to replace.' };
  if (/\s/.test(key)) return { ok: false, error: 'AutoCorrect text cannot contain spaces.' };
  if (key.length > 32) return { ok: false, error: 'AutoCorrect text is too long.' };
  if (!char) return { ok: false, error: 'Choose a symbol first.' };
  return {
    ok: true,
    options: { ...options, replacements: { ...options.replacements, [key]: char } },
  };
}

/* ------------------------------------------------------------------ */
/* Equations                                                           */
/* ------------------------------------------------------------------ */

export interface Equation {
  /** Linear source, Word/LaTeX-flavoured (`\frac{a}{b}`, `x^2`). */
  source: string;
  display: boolean;
}

export function normalizeEquation(value: unknown): Equation {
  const raw = (value ?? {}) as Partial<Equation>;
  return {
    source: typeof raw.source === 'string' ? raw.source.slice(0, 500) : '',
    display: raw.display === true,
  };
}

export interface EquationPreset {
  id: string;
  label: string;
  source: string;
}

export const EQUATION_GALLERY: EquationPreset[] = [
  {
    id: 'quadratic',
    label: 'Quadratic formula',
    source: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
  },
  { id: 'fraction', label: 'Fraction', source: '\\frac{a}{b}' },
  { id: 'sqrt', label: 'Square root', source: '\\sqrt{x^2 + y^2}' },
  { id: 'integral', label: 'Integral', source: '\\int_a^b f(x) dx' },
  { id: 'sum', label: 'Summation', source: '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}' },
  { id: 'product', label: 'Product', source: '\\prod_{i=1}^{n} a_i' },
  { id: 'limit', label: 'Limit', source: '\\lim_{x \\to \\infty} \\frac{1}{x} = 0' },
  { id: 'binomial', label: 'Binomial coefficient', source: '\\binom{n}{k} = \\frac{n!}{k!(n-k)!}' },
  { id: 'euler', label: "Euler's identity", source: 'e^{i\\pi} + 1 = 0' },
  { id: 'pythagoras', label: 'Pythagorean theorem', source: 'a^2 + b^2 = c^2' },
  { id: 'area-circle', label: 'Area of a circle', source: 'A = \\pi r^2' },
  {
    id: 'derivative',
    label: 'Derivative',
    source: "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h) - f(x)}{h}",
  },
];

const MATH_COMMANDS: Record<string, { preview: string; typst: string }> = {
  alpha: { preview: 'α', typst: 'alpha' },
  beta: { preview: 'β', typst: 'beta' },
  gamma: { preview: 'γ', typst: 'gamma' },
  delta: { preview: 'δ', typst: 'delta' },
  epsilon: { preview: 'ε', typst: 'epsilon' },
  theta: { preview: 'θ', typst: 'theta' },
  lambda: { preview: 'λ', typst: 'lambda' },
  mu: { preview: 'μ', typst: 'mu' },
  pi: { preview: 'π', typst: 'pi' },
  sigma: { preview: 'σ', typst: 'sigma' },
  tau: { preview: 'τ', typst: 'tau' },
  phi: { preview: 'φ', typst: 'phi' },
  omega: { preview: 'ω', typst: 'omega' },
  Delta: { preview: 'Δ', typst: 'Delta' },
  Sigma: { preview: 'Σ', typst: 'Sigma' },
  Omega: { preview: 'Ω', typst: 'Omega' },
  infty: { preview: '∞', typst: 'infinity' },
  times: { preview: '×', typst: 'times' },
  cdot: { preview: '·', typst: 'dot' },
  div: { preview: '÷', typst: 'div' },
  pm: { preview: '±', typst: 'plus.minus' },
  mp: { preview: '∓', typst: 'minus.plus' },
  leq: { preview: '≤', typst: 'lt.eq' },
  geq: { preview: '≥', typst: 'gt.eq' },
  neq: { preview: '≠', typst: 'eq.not' },
  approx: { preview: '≈', typst: 'approx' },
  equiv: { preview: '≡', typst: 'equiv' },
  to: { preview: '→', typst: 'arrow.r' },
  rightarrow: { preview: '→', typst: 'arrow.r' },
  leftarrow: { preview: '←', typst: 'arrow.l' },
  Rightarrow: { preview: '⇒', typst: 'arrow.r.double' },
  in: { preview: '∈', typst: 'in' },
  notin: { preview: '∉', typst: 'in.not' },
  subset: { preview: '⊂', typst: 'subset' },
  cup: { preview: '∪', typst: 'union' },
  cap: { preview: '∩', typst: 'sect' },
  forall: { preview: '∀', typst: 'forall' },
  exists: { preview: '∃', typst: 'exists' },
  emptyset: { preview: '∅', typst: 'nothing' },
  sum: { preview: '∑', typst: 'sum' },
  prod: { preview: '∏', typst: 'product' },
  int: { preview: '∫', typst: 'integral' },
  lim: { preview: 'lim', typst: 'lim' },
  sin: { preview: 'sin', typst: 'sin' },
  cos: { preview: 'cos', typst: 'cos' },
  tan: { preview: 'tan', typst: 'tan' },
  log: { preview: 'log', typst: 'log' },
  ln: { preview: 'ln', typst: 'ln' },
  left: { preview: '', typst: '' },
  right: { preview: '', typst: '' },
};

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
  x: 'ˣ',
};
const SUBSCRIPTS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  i: 'ᵢ',
  n: 'ₙ',
  x: 'ₓ',
};

/** Read a `{…}` group (or single token) starting at `index`. */
function readGroup(source: string, index: number): { text: string; next: number } {
  let i = index;
  while (source[i] === ' ') i += 1;
  if (source[i] !== '{') {
    return { text: source[i] ?? '', next: Math.min(i + 1, source.length) };
  }
  let depth = 0;
  const start = i + 1;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return { text: source.slice(start, i), next: i + 1 };
    }
  }
  return { text: source.slice(start), next: source.length };
}

function convertMath(source: string, mode: 'preview' | 'typst'): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const char = source[i] ?? '';
    if (char === '\\') {
      const match = /^\\([A-Za-z]+)/.exec(source.slice(i));
      if (!match?.[1]) {
        i += 1;
        continue;
      }
      const command = match[1];
      i += match[0].length;
      if (command === 'frac' || command === 'binom') {
        const numerator = readGroup(source, i);
        const denominator = readGroup(source, numerator.next);
        i = denominator.next;
        const top = convertMath(numerator.text, mode);
        const bottom = convertMath(denominator.text, mode);
        out +=
          mode === 'preview'
            ? command === 'binom'
              ? `(${top} choose ${bottom})`
              : `(${top})/(${bottom})`
            : command === 'binom'
              ? `binom(${top}, ${bottom})`
              : `frac(${top}, ${bottom})`;
        continue;
      }
      if (command === 'sqrt') {
        let degree = '';
        if (source[i] === '[') {
          const close = source.indexOf(']', i);
          if (close > i) {
            degree = convertMath(source.slice(i + 1, close), mode);
            i = close + 1;
          }
        }
        const radicand = readGroup(source, i);
        i = radicand.next;
        const inner = convertMath(radicand.text, mode);
        out +=
          mode === 'preview'
            ? degree
              ? `${degree}√(${inner})`
              : `√(${inner})`
            : degree
              ? `root(${degree}, ${inner})`
              : `sqrt(${inner})`;
        continue;
      }
      const known = MATH_COMMANDS[command];
      const rendered = known ? known[mode] : command;
      // Typst math identifiers need separation from a preceding letter
      // (`i pi`, not `ipi`).
      if (mode === 'typst' && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z]/.test(rendered)) out += ' ';
      out += rendered;
      if (mode === 'typst' && known?.typst && source[i] !== '^' && source[i] !== '_') out += ' ';
      continue;
    }
    if (char === '^' || char === '_') {
      const group = readGroup(source, i + 1);
      i = group.next;
      const inner = convertMath(group.text, mode);
      if (mode === 'typst') {
        out += group.text.length > 1 ? `${char}(${inner})` : `${char}${inner}`;
      } else {
        const map = char === '^' ? SUPERSCRIPTS : SUBSCRIPTS;
        out += [...inner].every((ch) => map[ch])
          ? [...inner].map((ch) => map[ch]).join('')
          : `${char}(${inner})`;
      }
      continue;
    }
    if (char === '{') {
      const group = readGroup(source, i);
      i = group.next;
      const inner = convertMath(group.text, mode);
      out += mode === 'typst' ? `(${inner})` : inner;
      continue;
    }
    if (char === '}') {
      i += 1;
      continue;
    }
    if (mode === 'typst' && (char === '#' || char === '$' || char === '@')) {
      i += 1;
      continue;
    }
    // Typst math reads a letter run as one identifier (`ac` is an
    // unknown variable); separate consecutive plain letters.
    if (mode === 'typst' && /[A-Za-z]/.test(char) && /[A-Za-z]$/.test(out)) out += ' ';
    out += char;
    i += 1;
  }
  return mode === 'typst' ? out.replace(/\s+/g, ' ').trim() : out;
}

export function equationPreview(source: string): string {
  return convertMath(source, 'preview');
}

export function equationTypst(source: string): string {
  return convertMath(source, 'typst');
}

/* ------------------------------------------------------------------ */
/* Ink equation recognition ($1-style template matching)               */
/* ------------------------------------------------------------------ */

export interface InkPoint {
  x: number;
  y: number;
}

export type InkStroke = InkPoint[];

type TemplateStroke = Array<[number, number]>;

const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number) => {
  const points: Array<[number, number]> = [];
  for (let step = 0; step <= 12; step += 1) {
    const angle = from + ((to - from) * step) / 12;
    points.push([cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)]);
  }
  return points;
};

const INK_TEMPLATES: Array<{ symbol: string; strokes: TemplateStroke[] }> = [
  {
    symbol: '+',
    strokes: [
      [
        [0.5, 0],
        [0.5, 1],
      ],
      [
        [0, 0.5],
        [1, 0.5],
      ],
    ],
  },
  {
    symbol: '−',
    strokes: [
      [
        [0, 0.5],
        [1, 0.5],
      ],
    ],
  },
  {
    symbol: '=',
    strokes: [
      [
        [0, 0.3],
        [1, 0.3],
      ],
      [
        [0, 0.7],
        [1, 0.7],
      ],
    ],
  },
  {
    symbol: '×',
    strokes: [
      [
        [0, 0],
        [1, 1],
      ],
      [
        [1, 0],
        [0, 1],
      ],
    ],
  },
  {
    symbol: '÷',
    strokes: [
      [
        [0, 0.5],
        [1, 0.5],
      ],
      [
        [0.48, 0.18],
        [0.52, 0.22],
      ],
      [
        [0.48, 0.78],
        [0.52, 0.82],
      ],
    ],
  },
  {
    symbol: '√',
    strokes: [
      [
        [0, 0.55],
        [0.25, 0.55],
        [0.45, 1],
        [0.7, 0],
        [1, 0],
      ],
    ],
  },
  {
    symbol: 'π',
    strokes: [
      [
        [0.1, 0.2],
        [0.9, 0.2],
      ],
      [
        [0.3, 0.2],
        [0.3, 1],
      ],
      [
        [0.7, 0.2],
        [0.7, 1],
      ],
    ],
  },
  {
    symbol: '∞',
    strokes: [
      Array.from({ length: 25 }, (_, step) => {
        const t = (step / 24) * Math.PI * 2;
        return [0.5 + 0.45 * Math.sin(t), 0.5 + 0.3 * Math.sin(t) * Math.cos(t)] as [
          number,
          number,
        ];
      }),
    ],
  },
  {
    symbol: '∑',
    strokes: [
      [
        [0.85, 0.05],
        [0.2, 0.05],
        [0.55, 0.5],
        [0.2, 0.95],
        [0.85, 0.95],
      ],
    ],
  },
  {
    symbol: '∫',
    strokes: [
      [
        [0.65, 0.05],
        [0.45, 0.1],
        [0.5, 0.35],
        [0.45, 0.65],
        [0.5, 0.9],
        [0.35, 0.95],
      ],
    ],
  },
  { symbol: '(', strokes: [arc(0.65, 0.5, 0.35, 0.5, -Math.PI / 2.4, Math.PI / 2.4).reverse()] },
  { symbol: ')', strokes: [arc(0.35, 0.5, 0.35, 0.5, -Math.PI / 2.4, Math.PI / 2.4)] },
  {
    symbol: 'α',
    strokes: [
      arc(0.4, 0.6, 0.3, 0.35, 0.6, Math.PI * 2.2),
      [
        [0.68, 0.3],
        [0.85, 0.95],
      ],
    ],
  },
  {
    symbol: 'β',
    strokes: [
      [
        [0.3, 0],
        [0.3, 1],
      ],
      arc(0.3, 0.25, 0.3, 0.25, -Math.PI / 2, Math.PI / 2),
      arc(0.3, 0.72, 0.35, 0.28, -Math.PI / 2, Math.PI / 2),
    ],
  },
  { symbol: '0', strokes: [arc(0.5, 0.5, 0.35, 0.5, 0, Math.PI * 2)] },
  {
    symbol: '1',
    strokes: [
      [
        [0.35, 0.25],
        [0.55, 0],
        [0.55, 1],
      ],
    ],
  },
  {
    symbol: '2',
    strokes: [[...arc(0.5, 0.3, 0.32, 0.3, Math.PI, Math.PI * 2.15), [0.18, 0.95], [0.85, 0.95]]],
  },
  {
    symbol: '3',
    strokes: [
      arc(0.45, 0.25, 0.3, 0.25, -Math.PI / 2, Math.PI / 1.6),
      arc(0.45, 0.72, 0.32, 0.28, -Math.PI / 1.8, Math.PI / 2),
    ],
  },
  {
    symbol: '4',
    strokes: [
      [
        [0.65, 1],
        [0.65, 0],
        [0.1, 0.65],
        [0.9, 0.65],
      ],
    ],
  },
  {
    symbol: '5',
    strokes: [
      [
        [0.8, 0.05],
        [0.25, 0.05],
        [0.25, 0.45],
        ...arc(0.45, 0.7, 0.32, 0.3, -Math.PI / 2.2, Math.PI / 1.4),
      ],
    ],
  },
  {
    symbol: '7',
    strokes: [
      [
        [0.1, 0.05],
        [0.9, 0.05],
        [0.4, 1],
      ],
    ],
  },
  {
    symbol: '8',
    strokes: [
      arc(0.5, 0.27, 0.26, 0.27, 0, Math.PI * 2),
      arc(0.5, 0.72, 0.32, 0.28, 0, Math.PI * 2),
    ],
  },
  {
    symbol: 'x',
    strokes: [
      [
        [0.1, 0.1],
        [0.9, 0.9],
      ],
      [
        [0.9, 0.1],
        [0.1, 0.9],
      ],
    ],
  },
  {
    symbol: '/',
    strokes: [
      [
        [0.8, 0],
        [0.2, 1],
      ],
    ],
  },
  {
    symbol: '<',
    strokes: [
      [
        [0.85, 0.1],
        [0.15, 0.5],
        [0.85, 0.9],
      ],
    ],
  },
  {
    symbol: '>',
    strokes: [
      [
        [0.15, 0.1],
        [0.85, 0.5],
        [0.15, 0.9],
      ],
    ],
  },
];

const INK_SAMPLES = 64;

function resampleStrokes(strokes: InkStroke[]): InkPoint[] {
  const segments: Array<{ from: InkPoint; to: InkPoint; length: number }> = [];
  let total = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i += 1) {
      const from = stroke[i - 1] as InkPoint;
      const to = stroke[i] as InkPoint;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length > 0) {
        segments.push({ from, to, length });
        total += length;
      }
    }
  }
  if (total === 0) return [];
  const step = total / (INK_SAMPLES - 1);
  const points: InkPoint[] = [];
  let carry = 0;
  for (const segment of segments) {
    let travelled = carry;
    while (travelled < segment.length && points.length < INK_SAMPLES) {
      const ratio = travelled / segment.length;
      points.push({
        x: segment.from.x + (segment.to.x - segment.from.x) * ratio,
        y: segment.from.y + (segment.to.y - segment.from.y) * ratio,
      });
      travelled += step;
    }
    carry = travelled - segment.length;
  }
  const lastStroke = strokes[strokes.length - 1];
  const last = lastStroke?.[lastStroke.length - 1];
  while (points.length < INK_SAMPLES && last) points.push({ ...last });
  return points.slice(0, INK_SAMPLES);
}

function normalizeInk(points: InkPoint[]): InkPoint[] {
  if (!points.length) return points;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const scale = Math.max(width, height) || 1;
  const cx = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const cy = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  return points.map((point) => ({ x: (point.x - cx) / scale, y: (point.y - cy) / scale }));
}

const templateClouds = INK_TEMPLATES.map((template) => ({
  symbol: template.symbol,
  points: normalizeInk(
    resampleStrokes(template.strokes.map((stroke) => stroke.map(([x, y]) => ({ x, y })))),
  ),
}));

export interface InkCandidate {
  symbol: string;
  /** 0–1, higher is a closer match. */
  score: number;
}

export function recognizeInkEquation(strokes: InkStroke[]): InkCandidate[] {
  const clean = (Array.isArray(strokes) ? strokes : [])
    .filter((stroke) => Array.isArray(stroke))
    .map((stroke) =>
      stroke
        .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
        .slice(0, 2000),
    )
    .filter((stroke) => stroke.length > 0)
    .slice(0, 16);
  const points = normalizeInk(resampleStrokes(clean));
  if (!points.length) return [];
  return templateClouds
    .map((template) => {
      let distance = 0;
      for (let i = 0; i < INK_SAMPLES; i += 1) {
        const a = points[i] as InkPoint;
        const b = template.points[i] as InkPoint;
        distance += Math.hypot(a.x - b.x, a.y - b.y);
      }
      distance /= INK_SAMPLES;
      return { symbol: template.symbol, score: Math.max(0, 1 - distance / 0.45) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}
