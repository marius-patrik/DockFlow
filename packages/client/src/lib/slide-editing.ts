import type { Slide, SlideDeck } from './slide-model';

/** Editing engine (slice 9, §2.6): find/replace, select, AutoCorrect,
 * AutoFormat, smart cut/paste spacing, word/paragraph ranges.
 * Pure and shared by the panel, the server procedures and tests. */

export interface FindOptions {
  matchCase?: boolean;
  wholeWord?: boolean;
}

export interface SlideTextMatch {
  slideIndex: number;
  slideId: string;
  /** Empty for slide notes. */
  shapeId: string;
  field: 'text' | 'notes' | 'table';
  /** Table cell coordinates when field is 'table'. */
  row?: number;
  col?: number;
  start: number;
  end: number;
  snippet: string;
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

function matchOffsets(text: string, query: string, options: FindOptions): number[] {
  if (!query) return [];
  const haystack = options.matchCase ? text : text.toLowerCase();
  const needle = options.matchCase ? query : query.toLowerCase();
  const offsets: number[] = [];
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) break;
    if (
      !options.wholeWord ||
      (!WORD_CHAR.test(text[at - 1] ?? ' ') && !WORD_CHAR.test(text[at + needle.length] ?? ' '))
    ) {
      offsets.push(at);
    }
    from = at + Math.max(1, needle.length);
  }
  return offsets;
}

function snippetAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start - 24);
  const to = Math.min(text.length, end + 24);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).replace(/\n/g, ' ')}${to < text.length ? '…' : ''}`;
}

/** Every occurrence of query in shape text, table cells and notes. */
export function findSlideText(
  deck: SlideDeck,
  query: string,
  options: FindOptions = {},
): SlideTextMatch[] {
  const matches: SlideTextMatch[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      for (const start of matchOffsets(shape.text, query, options)) {
        matches.push({
          slideIndex,
          slideId: slide.id,
          shapeId: shape.id,
          field: 'text',
          start,
          end: start + query.length,
          snippet: snippetAround(shape.text, start, start + query.length),
        });
      }
      shape.table?.rows.forEach((row, r) => {
        row.forEach((cell, c) => {
          for (const start of matchOffsets(cell, query, options)) {
            matches.push({
              slideIndex,
              slideId: slide.id,
              shapeId: shape.id,
              field: 'table',
              row: r,
              col: c,
              start,
              end: start + query.length,
              snippet: snippetAround(cell, start, start + query.length),
            });
          }
        });
      });
    }
    for (const start of matchOffsets(slide.notes, query, options)) {
      matches.push({
        slideIndex,
        slideId: slide.id,
        shapeId: '',
        field: 'notes',
        start,
        end: start + query.length,
        snippet: snippetAround(slide.notes, start, start + query.length),
      });
    }
  });
  return matches;
}

function replaceInText(
  text: string,
  query: string,
  replacement: string,
  options: FindOptions,
  onlyStart?: number,
): { text: string; count: number } {
  const offsets = matchOffsets(text, query, options).filter(
    (at) => onlyStart === undefined || at === onlyStart,
  );
  if (offsets.length === 0) return { text, count: 0 };
  let next = '';
  let cursor = 0;
  for (const at of offsets) {
    next += text.slice(cursor, at) + replacement;
    cursor = at + query.length;
  }
  return { text: next + text.slice(cursor), count: offsets.length };
}

/** Replace all matches, or the single match identified by `only`. */
export function replaceSlideMatches(
  deck: SlideDeck,
  query: string,
  replacement: string,
  options: FindOptions = {},
  only?: SlideTextMatch,
): { deck: SlideDeck; count: number } {
  if (!query) return { deck, count: 0 };
  let count = 0;
  const swap = (text: string, match: Partial<SlideTextMatch>) => {
    if (
      only &&
      (only.slideIndex !== match.slideIndex ||
        only.shapeId !== match.shapeId ||
        only.field !== match.field ||
        only.row !== match.row ||
        only.col !== match.col)
    ) {
      return text;
    }
    const result = replaceInText(text, query, replacement, options, only?.start);
    count += result.count;
    return result.text;
  };
  const slides = deck.slides.map((slide, slideIndex) => ({
    ...slide,
    notes: swap(slide.notes, { slideIndex, shapeId: '', field: 'notes' }),
    shapes: slide.shapes.map((shape) => ({
      ...shape,
      text: swap(shape.text, { slideIndex, shapeId: shape.id, field: 'text' }),
      table: shape.table
        ? {
            ...shape.table,
            rows: shape.table.rows.map((row, r) =>
              row.map((cell, c) =>
                swap(cell, { slideIndex, shapeId: shape.id, field: 'table', row: r, col: c }),
              ),
            ),
          }
        : shape.table,
    })),
  }));
  return { deck: count > 0 ? { ...deck, slides } : deck, count };
}

/** Ctrl+A context: shapes on the slide (text editing keeps native select). */
export function selectAllShapeIds(slide: Slide): string[] {
  return slide.shapes.filter((s) => !s.hidden).map((s) => s.id);
}

/** Select Objects: every object (non-placeholder) on the slide. */
export function selectObjectIds(slide: Slide): string[] {
  return slide.shapes.filter((s) => !s.hidden && s.role === 'none').map((s) => s.id);
}

/** Split text into plain/highlighted segments for canvas find marks. */
export function highlightSegments(
  text: string,
  query: string,
  options: FindOptions = {},
): { text: string; match: boolean }[] {
  const offsets = matchOffsets(text, query, options);
  if (offsets.length === 0) return [{ text, match: false }];
  const segments: { text: string; match: boolean }[] = [];
  let cursor = 0;
  for (const at of offsets) {
    if (at > cursor) segments.push({ text: text.slice(cursor, at), match: false });
    segments.push({ text: text.slice(at, at + query.length), match: true });
    cursor = at + query.length;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}

// --- AutoCorrect -----------------------------------------------------------

export interface AutoCorrectOptions {
  capitaliseSentences: boolean;
  correctTwoInitialCapitals: boolean;
  capitaliseDays: boolean;
  replaceAsYouType: boolean;
  smartQuotes: boolean;
  smartDashes: boolean;
  ellipsis: boolean;
  symbols: boolean;
  /** User replacement entries, applied over the built-in table. */
  replacements: Record<string, string>;
  /** Words never corrected (case-insensitive). */
  exceptions: string[];
}

export const DEFAULT_AUTOCORRECT: AutoCorrectOptions = {
  capitaliseSentences: true,
  correctTwoInitialCapitals: true,
  capitaliseDays: true,
  replaceAsYouType: true,
  smartQuotes: true,
  smartDashes: true,
  ellipsis: true,
  symbols: true,
  replacements: {},
  exceptions: [],
};

export const AUTOCORRECT_REPLACEMENTS: Record<string, string> = {
  teh: 'the',
  adn: 'and',
  recieve: 'receive',
  adress: 'address',
  seperate: 'separate',
  occured: 'occurred',
  goverment: 'government',
  enviroment: 'environment',
  wich: 'which',
  thier: 'their',
  freind: 'friend',
  beleive: 'believe',
  definately: 'definitely',
  neccessary: 'necessary',
  accomodate: 'accommodate',
  calender: 'calendar',
  collegue: 'colleague',
  existance: 'existence',
  independant: 'independent',
  libary: 'library',
  maintenence: 'maintenance',
  noticable: 'noticeable',
  posession: 'possession',
  preferance: 'preference',
  publich: 'publish',
  refering: 'referring',
  rember: 'remember',
  rythm: 'rhythm',
  sucess: 'success',
  tendancy: 'tendency',
  tommorow: 'tomorrow',
  truely: 'truly',
  wierd: 'weird',
  writen: 'written',
  dont: "don't",
  cant: "can't",
  wont: "won't",
  isnt: "isn't",
  didnt: "didn't",
  couldnt: "couldn't",
  shouldnt: "shouldn't",
  wouldnt: "wouldn't",
  havent: "haven't",
  thats: "that's",
  whats: "what's",
  ive: "I've",
  im: "I'm",
  id: "I'd",
  ill: "I'll",
  youre: "you're",
  theyre: "they're",
  weve: "we've",
  lets: "let's",
  alot: 'a lot',
  aswell: 'as well',
  infact: 'in fact',
  inorder: 'in order',
  upto: 'up to',
  inspite: 'in spite',
  atleast: 'at least',
  hte: 'the',
  taht: 'that',
  wiht: 'with',
  jsut: 'just',
  liek: 'like',
  mroe: 'more',
  msut: 'must',
  nwe: 'new',
  ot: 'to',
  fo: 'of',
  ti: 'it',
  abotu: 'about',
  agian: 'again',
  becuase: 'because',
  befor: 'before',
  cna: 'can',
  coudl: 'could',
  doign: 'doing',
  form: 'from',
  goign: 'going',
  hav: 'have',
  hsi: 'his',
  hwo: 'how',
  maek: 'make',
  mkae: 'make',
  nwo: 'now',
  peopel: 'people',
  shoudl: 'should',
  soem: 'some',
  taek: 'take',
  thna: 'than',
  thn: 'then',
  thsi: 'this',
  tihs: 'this',
  udner: 'under',
  woudl: 'would',
  yaer: 'year',
  yuo: 'you',
  yoru: 'your',
};

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function preserveCase(source: string, replacement: string): string {
  if (source.length > 1 && source === source.toUpperCase()) return replacement.toUpperCase();
  if (source[0] === source[0]?.toUpperCase()) {
    return (replacement[0] ?? '').toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/** Apply AutoCorrect rules; returns corrected text + change descriptions. */
export function autoCorrectText(
  text: string,
  options: AutoCorrectOptions = DEFAULT_AUTOCORRECT,
): { text: string; changes: string[] } {
  const changes: string[] = [];
  const exceptions = new Set(options.exceptions.map((w) => w.toLowerCase()));
  let next = text;

  if (options.symbols) {
    next = next
      .replace(/\(c\)/gi, '©')
      .replace(/\(r\)/gi, '®')
      .replace(/\(tm\)/gi, '™')
      .replace(/\(p\)/gi, '℗');
    if (next !== text) changes.push('symbols');
  }
  if (options.ellipsis) {
    const before = next;
    next = next.replace(/\.\.\./g, '…');
    if (next !== before) changes.push('ellipsis');
  }
  if (options.smartDashes) {
    const before = next;
    next = next.replace(/(\d)\s*--\s*(\d)/g, '$1–$2').replace(/ -- /g, ' — ');
    if (next !== before) changes.push('dashes');
  }
  if (options.replaceAsYouType) {
    const table = { ...AUTOCORRECT_REPLACEMENTS, ...options.replacements };
    next = next.replace(/[\p{L}']+/gu, (word) => {
      const replacement = table[word.toLowerCase()];
      if (!replacement || exceptions.has(word.toLowerCase())) return word;
      const fixed = preserveCase(word, replacement);
      if (fixed !== word) changes.push(`${word} → ${fixed}`);
      return fixed;
    });
  }
  if (options.smartQuotes) {
    const before = next;
    next = next
      .replace(/"([^"\n]*)"/g, '“$1”')
      .replace(/(\w)'(\w)/g, '$1’$2')
      .replace(/'([^'\n]*)'/g, '‘$1’');
    if (next !== before) changes.push('smart quotes');
  }
  if (options.correctTwoInitialCapitals) {
    next = next.replace(/\b([A-Z])([A-Z])([a-z]+)\b/g, (word, first, second, rest) => {
      if (exceptions.has(word.toLowerCase())) return word;
      changes.push(`${word} → ${first}${second.toLowerCase()}${rest}`);
      return `${first}${second.toLowerCase()}${rest}`;
    });
  }
  if (options.capitaliseDays) {
    next = next.replace(
      new RegExp(`\\b(${DAYS.join('|')})\\b`, 'gi'),
      (word) => (word[0] ?? '').toUpperCase() + word.slice(1).toLowerCase(),
    );
  }
  if (options.capitaliseSentences) {
    next = next.replace(
      /(^|[.!?…]\s+|\n\s*)([a-zà-ž])/g,
      (_m, prefix: string, letter: string) => prefix + letter.toUpperCase(),
    );
    next = next.replace(/\bi\b/g, 'I');
  }
  return { text: next, changes };
}

// --- AutoFormat ------------------------------------------------------------

export interface AutoFormatLine {
  listType: 'none' | 'bullet' | 'number';
  bulletChar: string;
  numberStart: number;
  text: string;
}

/** `- ` / `* ` / `• ` bullets and `1. ` / `1) ` numbering at line start. */
export function autoFormatLine(line: string): AutoFormatLine {
  const bullet = line.match(/^\s*([-*•·])\s+(.*)$/);
  if (bullet) {
    return { listType: 'bullet', bulletChar: '•', numberStart: 1, text: bullet[2] ?? '' };
  }
  const numbered = line.match(/^\s*(\d{1,3})[.)]\s+(.*)$/);
  if (numbered) {
    return {
      listType: 'number',
      bulletChar: '•',
      numberStart: Number(numbered[1]),
      text: numbered[2] ?? '',
    };
  }
  return { listType: 'none', bulletChar: '•', numberStart: 1, text: line };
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

const SUPERSCRIPT: Record<string, string> = {
  s: 'ˢ',
  t: 'ᵗ',
  n: 'ⁿ',
  d: 'ᵈ',
  r: 'ʳ',
  h: 'ʰ',
};

/** Fractions and ordinal suffixes as you type. */
export function autoFormatText(text: string): string {
  let next = text.replace(
    /\b(1\/2|1\/4|3\/4|1\/3|2\/3|1\/5|2\/5|3\/5|4\/5|1\/6|5\/6|1\/8|3\/8|5\/8|7\/8)\b/g,
    (fraction) => FRACTIONS[fraction] ?? fraction,
  );
  next = next.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_m, digits: string, suffix: string) => {
    const raised = suffix
      .toLowerCase()
      .split('')
      .map((letter) => SUPERSCRIPT[letter] ?? letter)
      .join('');
    return digits + raised;
  });
  return next;
}

/** A URL / email typed as a whole line becomes the shape hyperlink. */
export function detectHyperlink(text: string): string {
  const trimmed = text.trim();
  if (/^https?:\/\/\S+$/.test(trimmed)) return trimmed;
  if (/^www\.\S+\.\S+$/.test(trimmed)) return `https://${trimmed}`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
  return '';
}

// --- Smart cut / paste spacing ---------------------------------------------

/** Insert pasted text between before/after with single-space joins. */
export function smartPasteSpacing(before: string, pasted: string, after: string): string {
  const core = pasted.trim();
  if (!core) return before + after;
  const lead = before && !/[\s([{“‘]$/.test(before) && !/^[,.;:!?%)\]}”’]/.test(core) ? ' ' : '';
  const trail = after && !/^[\s,.;:!?%)\]}”’]/.test(after) && !/[([{“‘]$/.test(core) ? ' ' : '';
  return before + lead + core + trail + after;
}

/** Join the halves left by a cut without doubled or missing spaces. */
export function smartCutSpacing(before: string, after: string): string {
  if (!before || !after) return before + after;
  if (/\s$/.test(before) && /^\s/.test(after)) return before + after.replace(/^\s+/, '');
  if (!/\s$/.test(before) && !/^[\s,.;:!?]/.test(after)) return `${before} ${after}`;
  return before + after;
}

// --- Word / paragraph selection --------------------------------------------

export function wordRangeAt(text: string, caret: number): { start: number; end: number } {
  let start = Math.min(caret, text.length);
  let end = start;
  while (start > 0 && WORD_CHAR.test(text[start - 1] ?? '')) start--;
  while (end < text.length && WORD_CHAR.test(text[end] ?? '')) end++;
  return { start, end };
}

export function paragraphRangeAt(text: string, caret: number): { start: number; end: number } {
  const start = text.lastIndexOf('\n', Math.max(0, caret - 1)) + 1;
  const nextBreak = text.indexOf('\n', caret);
  return { start, end: nextBreak < 0 ? text.length : nextBreak };
}

export const EDITING_CATALOGUE = [
  { id: 'find', label: 'Find (Ctrl+F)', shortcut: 'Ctrl+F' },
  { id: 'replace', label: 'Replace (Ctrl+H)', shortcut: 'Ctrl+H' },
  { id: 'select-all', label: 'Select All', shortcut: 'Ctrl+A' },
  { id: 'select-objects', label: 'Select Objects', shortcut: '' },
  { id: 'selection-pane', label: 'Selection Pane', shortcut: '' },
  { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z' },
  { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Y' },
  { id: 'repeat', label: 'Repeat', shortcut: 'F4' },
  { id: 'autocorrect', label: 'AutoCorrect options', shortcut: '' },
  { id: 'spellcheck', label: 'Check spelling as you type', shortcut: '' },
] as const;
