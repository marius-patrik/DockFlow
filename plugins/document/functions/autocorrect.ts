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

export const SUPERSCRIPTS: Record<string, string> = {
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

export const SUBSCRIPTS: Record<string, string> = {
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

export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export interface AutoCorrectEdit {
  /** Offset from the end of textBefore where the replacement starts. */
  fromEnd: number;
  text: string;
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

export interface TextRange {
  from: number;
  to: number;
}

/** F8 extend-selection levels, Word order. */
export const EXTEND_LEVELS = ['word', 'sentence', 'paragraph', 'document'] as const;

export type ExtendLevel = (typeof EXTEND_LEVELS)[number];

export type AutoFormatBlockKind =
  'heading1' | 'heading2' | 'heading3' | 'bullet' | 'ordered' | 'quote' | 'code' | 'horizontalRule';
export { autoCorrectBeforeCursor } from './auto-correct-before-cursor';
export { autoCorrectText } from './auto-correct-text';
export { autoFormatBlock } from './auto-format-block';
export { expandAutoText } from './expand-auto-text';
export { extendRangeAt } from './extend-range-at';
export { formattingSignature } from './formatting-signature';
export { normalizeAutoCorrectOptions } from './normalize-auto-correct-options';
export { paragraphRangeAt } from './paragraph-range-at';
export { sentenceRangeAt } from './sentence-range-at';
export { wordRangeAt } from './word-range-at';
