/** Part 1 of 2 — split from ../symbols.ts; entry re-exports all parts. */
import type { AutoCorrectOptions } from '../autocorrect';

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
export const SYMBOL_NAMES: Record<string, string> = {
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

export function rangeChars(from: number, to: number, exclude: number[] = []): string[] {
  const chars: string[] = [];
  for (let cp = from; cp <= to; cp += 1) {
    if (!exclude.includes(cp)) chars.push(String.fromCodePoint(cp));
  }
  return chars;
}

export const SUBSET_CHARS: Record<string, string[]> = {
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

export let catalogueCache: SymbolEntry[] | null = null;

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

export function fold(text: string): string {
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

export const emojiList = (pairs: Array<[string, string]>) =>
  pairs.map(([char, name]) => ({ char, name }));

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
