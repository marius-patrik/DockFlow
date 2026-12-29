/**
 * Word AutoCorrect / AutoFormat / AutoText + selection-range engine
 * (parity §2 Editing). Pure text logic shared by the editor's
 * as-you-type hook (optimistic local echo for typing latency) and the
 * AutoFormat Document command; no DOM, no editor state.
 */

export interface AutoCorrectOptions {
  capitalizeSentences: boolean;
  capitalizeDays: boolean;
  twoInitialCapitals: boolean;
  accidentalCapsLock: boolean;
  replaceTextAsYouType: boolean;
  mathAutoCorrect: boolean;
  /** Words never corrected / abbreviations after which the next word
   * is not capitalised (Word's AutoCorrect exceptions). */
  exceptions: string[];
  /** User "replace text as you type" entries, merged over built-ins. */
  replacements: Record<string, string>;
}

export const DEFAULT_AUTOCORRECT_OPTIONS: AutoCorrectOptions = {
  capitalizeSentences: true,
  capitalizeDays: true,
  twoInitialCapitals: true,
  accidentalCapsLock: true,
  replaceTextAsYouType: true,
  mathAutoCorrect: true,
  exceptions: [
    'Dr.',
    'Mr.',
    'Mrs.',
    'Ms.',
    'Prof.',
    'Sr.',
    'Jr.',
    'St.',
    'e.g.',
    'i.e.',
    'etc.',
    'vs.',
    'approx.',
    'Fig.',
    'No.',
  ],
  replacements: {},
};

export function normalizeAutoCorrectOptions(raw: unknown): AutoCorrectOptions {
  const value = (raw ?? {}) as Partial<AutoCorrectOptions>;
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const exceptions = Array.isArray(value.exceptions)
    ? [
        ...new Set(
          value.exceptions.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()),
        ),
      ].slice(0, 500)
    : [...DEFAULT_AUTOCORRECT_OPTIONS.exceptions];
  const replacements: Record<string, string> = {};
  if (value.replacements && typeof value.replacements === 'object') {
    for (const [from, to] of Object.entries(value.replacements).slice(0, 500)) {
      if (from.trim() && typeof to === 'string' && to) replacements[from.trim()] = to;
    }
  }
  return {
    capitalizeSentences: bool(value.capitalizeSentences, true),
    capitalizeDays: bool(value.capitalizeDays, true),
    twoInitialCapitals: bool(value.twoInitialCapitals, true),
    accidentalCapsLock: bool(value.accidentalCapsLock, true),
    replaceTextAsYouType: bool(value.replaceTextAsYouType, true),
    mathAutoCorrect: bool(value.mathAutoCorrect, true),
    exceptions,
    replacements,
  };
}

/** Word's built-in "replace text as you type" entries (common subset). */
export const BUILTIN_REPLACEMENTS: Record<string, string> = {
  '(c)': '©',
  '(r)': '®',
  '(tm)': '™',
  '(p)': '§',
  '...': '…',
  '-->': '→',
  '<--': '←',
  '<->': '↔',
  '==>': '⇒',
  '1/2': '½',
  '1/4': '¼',
  '3/4': '¾',
  '1/3': '⅓',
  '2/3': '⅔',
  '1/8': '⅛',
  '3/8': '⅜',
  '5/8': '⅝',
  '7/8': '⅞',
  '+-': '±',
  teh: 'the',
  recieve: 'receive',
  adress: 'address',
  seperate: 'separate',
  occured: 'occurred',
  accomodate: 'accommodate',
  enviroment: 'environment',
  goverment: 'government',
  neccessary: 'necessary',
  untill: 'until',
  withing: 'within',
  writen: 'written',
  langage: 'language',
  publich: 'publish',
  realy: 'really',
  thier: 'their',
  wierd: 'weird',
  existance: 'existence',
  independant: 'independent',
  knowlege: 'knowledge',
  libary: 'library',
  maintainance: 'maintenance',
  noticable: 'noticeable',
  posession: 'possession',
  preferance: 'preference',
  refering: 'referring',
  remeber: 'remember',
  rythm: 'rhythm',
  succesful: 'successful',
  tommorrow: 'tomorrow',
  tounge: 'tongue',
  vaccuum: 'vacuum',
  wich: 'which',
};

/** Math AutoCorrect: \name and operator sequences (Word math autocorrect). */
export const MATH_REPLACEMENTS: Record<string, string> = {
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\delta': 'δ',
  '\\epsilon': 'ε',
  '\\zeta': 'ζ',
  '\\eta': 'η',
  '\\theta': 'θ',
  '\\iota': 'ι',
  '\\kappa': 'κ',
  '\\lambda': 'λ',
  '\\mu': 'μ',
  '\\nu': 'ν',
  '\\xi': 'ξ',
  '\\pi': 'π',
  '\\rho': 'ρ',
  '\\sigma': 'σ',
  '\\tau': 'τ',
  '\\upsilon': 'υ',
  '\\phi': 'φ',
  '\\chi': 'χ',
  '\\psi': 'ψ',
  '\\omega': 'ω',
  '\\Alpha': 'Α',
  '\\Beta': 'Β',
  '\\Gamma': 'Γ',
  '\\Delta': 'Δ',
  '\\Theta': 'Θ',
  '\\Lambda': 'Λ',
  '\\Pi': 'Π',
  '\\Sigma': 'Σ',
  '\\Phi': 'Φ',
  '\\Psi': 'Ψ',
  '\\Omega': 'Ω',
  '\\infty': '∞',
  '\\sum': '∑',
  '\\prod': '∏',
  '\\int': '∫',
  '\\sqrt': '√',
  '\\partial': '∂',
  '\\nabla': '∇',
  '\\forall': '∀',
  '\\exists': '∃',
  '\\in': '∈',
  '\\notin': '∉',
  '\\subset': '⊂',
  '\\supset': '⊃',
  '\\cup': '∪',
  '\\cap': '∩',
  '\\emptyset': '∅',
  '\\times': '×',
  '\\div': '÷',
  '\\pm': '±',
  '\\mp': '∓',
  '\\leq': '≤',
  '\\geq': '≥',
  '\\neq': '≠',
  '\\approx': '≈',
  '\\equiv': '≡',
  '\\propto': '∝',
  '\\angle': '∠',
  '\\perp': '⊥',
  '\\parallel': '∥',
  '\\therefore': '∴',
  '\\because': '∵',
  '\\rightarrow': '→',
  '\\leftarrow': '←',
  '\\Rightarrow': '⇒',
  '\\Leftarrow': '⇐',
  '\\Leftrightarrow': '⇔',
  '<=': '≤',
  '>=': '≥',
  '!=': '≠',
  '==': '≡',
  '~=': '≈',
  '+-': '±',
  '-+': '∓',
  '...': '…',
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
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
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
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  o: 'ₒ',
  x: 'ₓ',
  n: 'ₙ',
};

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const isLetter = (ch: string) => /[\p{L}]/u.test(ch);

function matchCase(source: string, replacement: string): string {
  if (source.length > 1 && source === source.toUpperCase() && source !== source.toLowerCase()) {
    return replacement.toUpperCase();
  }
  if (source[0] && source[0] === source[0].toUpperCase() && isLetter(source[0])) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function isException(word: string, options: AutoCorrectOptions): boolean {
  return options.exceptions.some((entry) => entry.toLowerCase() === word.toLowerCase());
}

/** Correct one completed word (no surrounding punctuation). */
export function correctWord(
  word: string,
  options: AutoCorrectOptions,
  sentenceStart: boolean,
): string {
  if (!word || isException(word, options)) return word;
  let result = word;
  if (options.replaceTextAsYouType) {
    const table = { ...BUILTIN_REPLACEMENTS, ...options.replacements };
    const hit = table[result] ?? table[result.toLowerCase()];
    if (hit !== undefined) result = matchCase(word, hit);
  }
  if (options.mathAutoCorrect && MATH_REPLACEMENTS[result]) {
    result = MATH_REPLACEMENTS[result] ?? result;
  }
  // Accidental cAPS LOCK: tHE -> The, hELLO -> Hello.
  if (
    options.accidentalCapsLock &&
    result.length > 1 &&
    isLetter(result[0] ?? '') &&
    result[0] === result[0]?.toLowerCase() &&
    result.slice(1) === result.slice(1).toUpperCase() &&
    result.slice(1) !== result.slice(1).toLowerCase()
  ) {
    result = result.charAt(0).toUpperCase() + result.slice(1).toLowerCase();
    return result;
  }
  // TWo INitial capitals -> Two Initial.
  if (
    options.twoInitialCapitals &&
    result.length > 2 &&
    result[0] === result[0]?.toUpperCase() &&
    result[1] === result[1]?.toUpperCase() &&
    isLetter(result[1] ?? '') &&
    result.slice(2) === result.slice(2).toLowerCase() &&
    result.slice(2) !== result.slice(2).toUpperCase()
  ) {
    result = result.charAt(0) + result.charAt(1).toLowerCase() + result.slice(2);
  }
  if (options.capitalizeDays && DAYS.includes(result.toLowerCase())) {
    result = result.charAt(0).toUpperCase() + result.slice(1).toLowerCase();
  }
  if (options.capitalizeSentences && sentenceStart && /\p{Script=Latin}/u.test(result[0] ?? '')) {
    result = result.charAt(0).toUpperCase() + result.slice(1);
  }
  return result;
}

/** True when the text before a word ends a sentence (exceptions aware). */
export function isSentenceStart(textBefore: string, options: AutoCorrectOptions): boolean {
  const trimmed = textBefore.replace(/\s+$/, '');
  if (!trimmed) return true;
  if (/[.!?…]["'”’)]?$/.test(trimmed)) {
    const lastWord = trimmed.match(/([\p{L}.]+)["'”’)]?$/u)?.[1] ?? '';
    if (lastWord && isException(lastWord, options)) return false;
    // Single initial (J. Smith) does not end a sentence.
    if (/^\p{Lu}\.$/u.test(lastWord)) return false;
    return true;
  }
  return /\n\s*$/.test(textBefore);
}

export interface AutoCorrectEdit {
  /** Offset from the end of textBefore where the replacement starts. */
  fromEnd: number;
  text: string;
}

/**
 * As-you-type correction for the word just completed before the
 * cursor (trigger character not included). Null = no change.
 */
export function autoCorrectBeforeCursor(
  textBefore: string,
  options: AutoCorrectOptions,
): AutoCorrectEdit | null {
  const match = textBefore.match(/([^\s]+)$/);
  if (!match?.[1]) return null;
  const token = match[1];
  // Split trailing punctuation the user may have typed before space.
  const punct = token.match(/^(.*?)([.,;:!?)\]]*)$/);
  const word = punct?.[1] ?? token;
  const tail = punct?.[2] ?? '';
  if (!word) return null;
  const beforeWord = textBefore.slice(0, textBefore.length - token.length);
  let corrected = correctWord(word, options, isSentenceStart(beforeWord, options));
  if (options.mathAutoCorrect) corrected = applyMathScripts(corrected);
  if (corrected === word) return null;
  return { fromEnd: token.length, text: corrected + tail };
}

/** x^2 -> x², x_(n+1) -> x₍ₙ₊₁₎ style script conversion. */
export function applyMathScripts(text: string): string {
  return text
    .replace(/\^\(([^)]+)\)/g, (whole, inner: string) =>
      [...inner].every((ch) => SUPERSCRIPTS[ch])
        ? [...inner].map((ch) => SUPERSCRIPTS[ch]).join('')
        : whole,
    )
    .replace(/_\(([^)]+)\)/g, (whole, inner: string) =>
      [...inner].every((ch) => SUBSCRIPTS[ch])
        ? [...inner].map((ch) => SUBSCRIPTS[ch]).join('')
        : whole,
    )
    .replace(/\^([0-9n x+-])/g, (whole, ch: string) => SUPERSCRIPTS[ch] ?? whole)
    .replace(/_([0-9aeox+-])/g, (whole, ch: string) => SUBSCRIPTS[ch] ?? whole);
}

/** Whole-text AutoCorrect (AutoFormat Document's text pass). */
export function autoCorrectText(text: string, options: AutoCorrectOptions): string {
  let result = text;
  // Symbol sequences first (not word-boundary dependent).
  if (options.replaceTextAsYouType) {
    result = result
      .replace(/\(c\)/gi, '©')
      .replace(/\(r\)/gi, '®')
      .replace(/\(tm\)/gi, '™')
      .replace(/\.\.\./g, '…')
      .replace(/-->/g, '→')
      .replace(/<--/g, '←')
      .replace(/\b1\/2\b/g, '½')
      .replace(/\b1\/4\b/g, '¼')
      .replace(/\b3\/4\b/g, '¾')
      .replace(/(\d)\s*--\s*(\d)/g, '$1–$2')
      .replace(/\s--\s/g, ' — ')
      .replace(/"([^"\n]+)"/g, '“$1”')
      .replace(/'([^'\n]+)'/g, '‘$1’')
      .replace(/(\w)'(\w)/g, '$1’$2');
  }
  if (options.mathAutoCorrect) {
    result = result.replace(/\\[A-Za-z]+/g, (name) => MATH_REPLACEMENTS[name] ?? name);
    result = result.replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/!=/g, '≠');
    result = applyMathScripts(result);
  }
  // Word-by-word pass with sentence context.
  result = result.replace(/[\p{L}][\p{L}'’-]*/gu, (word, offset: number, whole: string) => {
    return correctWord(word, options, isSentenceStart(whole.slice(0, offset), options));
  });
  return result;
}

/** Built-in AutoText / Building Blocks entries (Word gallery subset). */
export const BUILTIN_AUTOTEXT: Record<string, string> = {
  'Best regards': 'Best regards,\n',
  'Kind regards': 'Kind regards,\n',
  'Dear Sir or Madam': 'Dear Sir or Madam,\n\n',
  'To whom it may concern': 'To whom it may concern,\n\n',
  'Yours faithfully': 'Yours faithfully,\n',
  'Yours sincerely': 'Yours sincerely,\n',
  'Thank you': 'Thank you for your time and consideration.',
  'Please find attached': 'Please find attached ',
  'As discussed': 'As discussed, ',
  'Lorem ipsum':
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  'Confidentiality notice':
    'This message and any attachments are confidential and intended solely for the addressee. If you have received this message in error, please notify the sender and delete it.',
};

export function expandAutoText(name: string, userEntries: Record<string, string>): string | null {
  const entries = { ...BUILTIN_AUTOTEXT, ...userEntries };
  const exact = entries[name];
  if (exact !== undefined) return exact;
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(entries)) {
    if (key.toLowerCase() === lower) return value;
  }
  // F3 expands a unique prefix, as in Word.
  const prefixes = Object.entries(entries).filter(([key]) => key.toLowerCase().startsWith(lower));
  return prefixes.length === 1 ? (prefixes[0]?.[1] ?? null) : null;
}

export interface TextRange {
  from: number;
  to: number;
}

export function wordRangeAt(text: string, offset: number): TextRange {
  let from = Math.min(offset, text.length);
  let to = from;
  while (from > 0 && /[\p{L}\p{N}'’-]/u.test(text[from - 1] ?? '')) from -= 1;
  while (to < text.length && /[\p{L}\p{N}'’-]/u.test(text[to] ?? '')) to += 1;
  return { from, to };
}

export function sentenceRangeAt(text: string, offset: number): TextRange {
  let from = Math.min(offset, text.length);
  while (from > 0) {
    const before = text.slice(0, from);
    if (/[.!?…]["'”’)]?\s+$/.test(before) || before.endsWith('\n')) break;
    from -= 1;
  }
  let to = Math.min(offset, text.length);
  while (to < text.length) {
    to += 1;
    if (/[.!?…]["'”’)]?$/.test(text.slice(0, to))) break;
    if (text[to - 1] === '\n') {
      to -= 1;
      break;
    }
  }
  while (from < to && /\s/.test(text[from] ?? '')) from += 1;
  return { from, to };
}

export function paragraphRangeAt(text: string, offset: number): TextRange {
  const from = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
  const end = text.indexOf('\n', offset);
  return { from, to: end === -1 ? text.length : end };
}

/** F8 extend-selection levels, Word order. */
export const EXTEND_LEVELS = ['word', 'sentence', 'paragraph', 'document'] as const;
export type ExtendLevel = (typeof EXTEND_LEVELS)[number];

export function extendRangeAt(text: string, offset: number, level: ExtendLevel): TextRange {
  switch (level) {
    case 'word':
      return wordRangeAt(text, offset);
    case 'sentence':
      return sentenceRangeAt(text, offset);
    case 'paragraph':
      return paragraphRangeAt(text, offset);
    case 'document':
      return { from: 0, to: text.length };
  }
}

/** Stable signature of a run's formatting for Select Similar Formatting. */
export function formattingSignature(
  marks: Array<{ type: string; attrs?: Record<string, unknown> | null }>,
): string {
  return marks
    .map((mark) => {
      const attrs = mark.attrs
        ? Object.entries(mark.attrs)
            .filter(([, value]) => value !== null && value !== undefined)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
            .join(',')
        : '';
      return attrs ? `${mark.type}(${attrs})` : mark.type;
    })
    .sort()
    .join('|');
}

export type AutoFormatBlockKind =
  'heading1' | 'heading2' | 'heading3' | 'bullet' | 'ordered' | 'quote' | 'code' | 'horizontalRule';

/** AutoFormat-as-you-type block patterns (Word: # heading, * bullet…). */
export function autoFormatBlock(line: string): { kind: AutoFormatBlockKind; text: string } | null {
  const heading = line.match(/^(#{1,3})\s+(.+)$/);
  if (heading?.[1] && heading[2]) {
    return {
      kind: `heading${heading[1].length}` as AutoFormatBlockKind,
      text: heading[2],
    };
  }
  const bullet = line.match(/^[*•-]\s+(.+)$/);
  if (bullet?.[1]) return { kind: 'bullet', text: bullet[1] };
  const ordered = line.match(/^\d+[.)]\s+(.+)$/);
  if (ordered?.[1]) return { kind: 'ordered', text: ordered[1] };
  const quote = line.match(/^>\s+(.+)$/);
  if (quote?.[1]) return { kind: 'quote', text: quote[1] };
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
    return { kind: 'horizontalRule', text: '' };
  }
  return null;
}
