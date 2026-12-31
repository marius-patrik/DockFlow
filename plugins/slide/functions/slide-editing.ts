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

export const WORD_CHAR = /[\p{L}\p{N}_]/u;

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

export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

// --- AutoFormat ------------------------------------------------------------

export interface AutoFormatLine {
  listType: 'none' | 'bullet' | 'number';
  bulletChar: string;
  numberStart: number;
  text: string;
}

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

export const SUPERSCRIPT: Record<string, string> = {
  s: 'ˢ',
  t: 'ᵗ',
  n: 'ⁿ',
  d: 'ᵈ',
  r: 'ʳ',
  h: 'ʰ',
};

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
export { autoCorrectText } from './auto-correct-text';
export { autoFormatLine } from '../../../packages/client/src/lib/auto-format-line';
export { autoFormatText } from '../../../packages/client/src/lib/auto-format-text';
export { detectHyperlink } from '../../../packages/client/src/lib/detect-hyperlink';
export { selectAllShapeIds } from '../../../packages/client/src/lib/select-all-shape-ids';
export { findSlideText } from '../../../packages/client/src/lib/find-slide-text';
export { replaceSlideMatches } from '../../../packages/client/src/lib/replace-slide-matches';
export { selectObjectIds } from '../../../packages/client/src/lib/select-object-ids';
export { highlightSegments } from '../../explorer/functions/workspace-search/highlight-segments';
export { smartCutSpacing } from '../../../packages/client/src/lib/smart-cut-spacing';
export { smartPasteSpacing } from '../../document/functions/smart-paste-spacing';
