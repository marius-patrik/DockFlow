/**
 * Document View engine (Word §10, .agents/notes/requirements/document-view.md).
 * Pure model + helpers shared by the panel and `document.view.*`
 * (auto-MCP). View settings are presentation state only.
 */

export const VIEW_MODES = [
  'print',
  'read',
  'web',
  'outline',
  'draft',
  'focus',
  'immersive',
] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export const ZOOM_FIT_MODES = [
  'percent',
  'fit-page',
  'text-width',
  'whole-page',
  'many-pages',
  'page-width',
  'one-page',
  'multiple-pages',
] as const;
export type ZoomFitMode = (typeof ZOOM_FIT_MODES)[number];

export const NAV_TABS = ['headings', 'pages', 'results'] as const;
export type NavTab = (typeof NAV_TABS)[number];

export const STATUS_ITEMS = [
  'page',
  'words',
  'proofing',
  'language',
  'track-changes',
  'section',
  'line-column',
  'locks',
] as const;
export type StatusItem = (typeof STATUS_ITEMS)[number];

export const BROWSE_KINDS = [
  'page',
  'section',
  'comment',
  'footnote',
  'endnote',
  'field',
  'table',
  'graphic',
  'heading',
  'edit',
] as const;
export type BrowseKind = (typeof BROWSE_KINDS)[number];

export interface GridSettings {
  spacingCm: number;
  originXCm: number;
  originYCm: number;
  snap: boolean;
}

export interface ImmersiveSettings {
  columnWidth: 'narrow' | 'moderate' | 'wide';
  pageColour: 'default' | 'sepia' | 'dark' | 'contrast';
  lineFocus: 0 | 1 | 3 | 5;
  textSpacing: 'normal' | 'loose' | 'very-loose';
  syllables: boolean;
  partsOfSpeech: boolean;
  pictureDictionary: boolean;
  readAloud: boolean;
}

export interface ViewSettings {
  mode: ViewMode;
  pageDark: boolean;
  rulers: boolean;
  verticalRuler: boolean;
  gridlines: boolean;
  grid: GridSettings;
  navigationPane: boolean;
  navTab: NavTab;
  navHeadingLevels: number;
  zoomFit: ZoomFitMode;
  manyPages: number;
  split: boolean;
  syncScroll: boolean;
  readColumns: 1 | 2;
  readTextSize: number;
  editInReadMode: boolean;
  outlineShowFormatting: boolean;
  outlineFirstLineOnly: boolean;
  outlineShowLevels: number;
  draftFont: boolean;
  styleAreaCm: number;
  immersive: ImmersiveSettings;
  statusItems: StatusItem[];
  browseKind: BrowseKind;
}

export const DEFAULT_VIEW_SETTINGS: ViewSettings = {
  mode: 'print',
  pageDark: false,
  rulers: false,
  verticalRuler: false,
  gridlines: false,
  grid: { spacingCm: 0.5, originXCm: 0, originYCm: 0, snap: false },
  navigationPane: false,
  navTab: 'headings',
  navHeadingLevels: 3,
  zoomFit: 'percent',
  manyPages: 4,
  split: false,
  syncScroll: true,
  readColumns: 2,
  readTextSize: 100,
  editInReadMode: false,
  outlineShowFormatting: true,
  outlineFirstLineOnly: false,
  outlineShowLevels: 9,
  draftFont: false,
  styleAreaCm: 0,
  immersive: {
    columnWidth: 'moderate',
    pageColour: 'default',
    lineFocus: 0,
    textSpacing: 'normal',
    syllables: false,
    partsOfSpeech: false,
    pictureDictionary: false,
    readAloud: false,
  },
  statusItems: ['page', 'words', 'proofing', 'language'],
  browseKind: 'page',
};

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
};
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

/** Junk-tolerant normalisation of persisted / supplied view settings. */
export function normalizeViewSettings(input: unknown): ViewSettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const grid = (raw.grid && typeof raw.grid === 'object' ? raw.grid : {}) as Record<
    string,
    unknown
  >;
  const imm = (raw.immersive && typeof raw.immersive === 'object' ? raw.immersive : {}) as Record<
    string,
    unknown
  >;
  const d = DEFAULT_VIEW_SETTINGS;
  const statusItems = Array.isArray(raw.statusItems)
    ? [
        ...new Set(
          raw.statusItems.filter((i): i is StatusItem =>
            (STATUS_ITEMS as readonly string[]).includes(String(i)),
          ),
        ),
      ]
    : d.statusItems;
  return {
    mode: pick(raw.mode, VIEW_MODES, d.mode),
    pageDark: bool(raw.pageDark, d.pageDark),
    rulers: bool(raw.rulers, d.rulers),
    verticalRuler: bool(raw.verticalRuler, d.verticalRuler),
    gridlines: bool(raw.gridlines, d.gridlines),
    grid: {
      spacingCm: clamp(grid.spacingCm, 0.1, 5, d.grid.spacingCm),
      originXCm: clamp(grid.originXCm, -10, 10, 0),
      originYCm: clamp(grid.originYCm, -10, 10, 0),
      snap: bool(grid.snap, false),
    },
    navigationPane: bool(raw.navigationPane, d.navigationPane),
    navTab: pick(raw.navTab, NAV_TABS, d.navTab),
    navHeadingLevels: Math.round(clamp(raw.navHeadingLevels, 1, 9, d.navHeadingLevels)),
    zoomFit: pick(raw.zoomFit, ZOOM_FIT_MODES, d.zoomFit),
    manyPages: Math.round(clamp(raw.manyPages, 2, 16, d.manyPages)),
    split: bool(raw.split, d.split),
    syncScroll: bool(raw.syncScroll, d.syncScroll),
    readColumns: raw.readColumns === 1 ? 1 : 2,
    readTextSize: Math.round(clamp(raw.readTextSize, 50, 300, d.readTextSize)),
    editInReadMode: bool(raw.editInReadMode, d.editInReadMode),
    outlineShowFormatting: bool(raw.outlineShowFormatting, d.outlineShowFormatting),
    outlineFirstLineOnly: bool(raw.outlineFirstLineOnly, d.outlineFirstLineOnly),
    outlineShowLevels: Math.round(clamp(raw.outlineShowLevels, 1, 9, d.outlineShowLevels)),
    draftFont: bool(raw.draftFont, d.draftFont),
    styleAreaCm: clamp(raw.styleAreaCm, 0, 10, d.styleAreaCm),
    immersive: {
      columnWidth: pick(imm.columnWidth, ['narrow', 'moderate', 'wide'] as const, 'moderate'),
      pageColour: pick(
        imm.pageColour,
        ['default', 'sepia', 'dark', 'contrast'] as const,
        'default',
      ),
      lineFocus: ([0, 1, 3, 5].includes(Number(imm.lineFocus)) ? Number(imm.lineFocus) : 0) as
        | 0
        | 1
        | 3
        | 5,
      textSpacing: pick(imm.textSpacing, ['normal', 'loose', 'very-loose'] as const, 'normal'),
      syllables: bool(imm.syllables, false),
      partsOfSpeech: bool(imm.partsOfSpeech, false),
      pictureDictionary: bool(imm.pictureDictionary, false),
      readAloud: bool(imm.readAloud, false),
    },
    statusItems,
    browseKind: pick(raw.browseKind, BROWSE_KINDS, d.browseKind),
  };
}

export function viewCatalogue() {
  return {
    modes: [...VIEW_MODES],
    zoomFitModes: [...ZOOM_FIT_MODES],
    navTabs: [...NAV_TABS],
    statusItems: [...STATUS_ITEMS],
    browseKinds: [...BROWSE_KINDS],
    defaults: DEFAULT_VIEW_SETTINGS,
  };
}

/** Zoom percent for a fit mode given viewport + page geometry (px). */
export function zoomFitPercent(input: {
  mode: ZoomFitMode;
  viewportWidth: number;
  viewportHeight: number;
  pageWidth: number;
  pageHeight: number;
  textWidth?: number;
  manyPages?: number;
  percent?: number;
}): number {
  const vw = Math.max(1, input.viewportWidth || 1);
  const vh = Math.max(1, input.viewportHeight || 1);
  const pw = Math.max(1, input.pageWidth || 1);
  const ph = Math.max(1, input.pageHeight || 1);
  const tw = Math.max(1, input.textWidth || pw);
  let ratio: number;
  switch (input.mode) {
    case 'page-width':
      ratio = vw / pw;
      break;
    case 'text-width':
      ratio = vw / tw;
      break;
    case 'fit-page':
    case 'whole-page':
    case 'one-page':
      ratio = Math.min(vw / pw, vh / ph);
      break;
    case 'many-pages':
    case 'multiple-pages': {
      const count = Math.min(16, Math.max(2, Math.round(input.manyPages || 4)));
      const cols = Math.ceil(Math.sqrt(count));
      const rows = Math.ceil(count / cols);
      ratio = Math.min(vw / (pw * cols), vh / (ph * rows));
      break;
    }
    default:
      return Math.min(500, Math.max(10, Math.round(input.percent || 100)));
  }
  return Math.min(500, Math.max(10, Math.floor(ratio * 100)));
}

/** Ruler ticks every 0.5cm, labelled each cm, up to lengthCm. */
export function rulerTicks(lengthCm: number, originCm = 0) {
  const ticks: Array<{ cm: number; major: boolean; label: string | null }> = [];
  const steps = Math.max(0, Math.floor(Math.min(100, lengthCm) * 2));
  for (let i = 0; i <= steps; i += 1) {
    const cm = originCm + i / 2;
    ticks.push({ cm, major: i % 2 === 0, label: i % 2 === 0 ? String(Math.round(cm)) : null });
  }
  return ticks;
}

export interface OutlineEntry {
  index: number;
  level: number; // 1-9 heading, 0 body
  text: string;
  firstLine: string;
}

interface DocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
}

function nodeText(node: DocNode): string {
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(nodeText).join('');
}

/** Outline entries from document JSON (headings + outline-level attrs). */
export function outlineEntries(doc: unknown): OutlineEntry[] {
  const root = (doc && typeof doc === 'object' ? doc : {}) as DocNode;
  const blocks = root.type === 'doc' ? (root.content ?? []) : [root];
  return blocks.map((block, index) => {
    const text = nodeText(block);
    let level = 0;
    if (block.type === 'heading') {
      level = Math.min(9, Math.max(1, Number(block.attrs?.level) || 1));
    } else if (typeof block.attrs?.outlineLevel === 'number') {
      level = Math.min(9, Math.max(0, block.attrs.outlineLevel));
    }
    return { index, level, text, firstLine: text.split('\n')[0]?.slice(0, 120) ?? '' };
  });
}

/** Entries visible in outline view given show-levels + collapsed headings. */
export function visibleOutline(
  entries: OutlineEntry[],
  showLevels: number,
  collapsed: ReadonlySet<number> = new Set(),
): OutlineEntry[] {
  const out: OutlineEntry[] = [];
  let hideBelow = Number.POSITIVE_INFINITY;
  for (const entry of entries) {
    if (entry.level > 0 && entry.level <= hideBelow) hideBelow = Number.POSITIVE_INFINITY;
    if (hideBelow !== Number.POSITIVE_INFINITY) continue;
    if (entry.level === 0 || entry.level <= showLevels) out.push(entry);
    if (collapsed.has(entry.index) && entry.level > 0) hideBelow = entry.level;
  }
  return out;
}

/** Promote/demote an outline block level (heading 1-9, 10 = body). */
export function outlineLevelAfter(level: number, delta: -1 | 1): number {
  const current = level === 0 ? 10 : level;
  const next = Math.min(10, Math.max(1, current + delta));
  return next === 10 ? 0 : next;
}

/** Index a block moves to for outline move up/down (swaps whole subtree). */
export function outlineMoveTarget(
  entries: OutlineEntry[],
  index: number,
  direction: -1 | 1,
): { from: number; to: number; insertAt: number } | null {
  const entry = entries[index];
  if (!entry) return null;
  const subtreeEnd = (start: number) => {
    const level = entries[start]?.level ?? 0;
    let end = start + 1;
    while (end < entries.length) {
      const next = entries[end];
      if (!next || (level > 0 && next.level > 0 && next.level <= level)) break;
      if (level === 0) break;
      end += 1;
    }
    return end;
  };
  const end = subtreeEnd(index);
  if (direction === -1) {
    if (index === 0) return null;
    let prev = index - 1;
    while (prev > 0 && (entries[prev]?.level ?? 0) > (entry.level || 10)) prev -= 1;
    return { from: index, to: end, insertAt: prev };
  }
  if (end >= entries.length) return null;
  const nextEnd = subtreeEnd(end);
  return { from: index, to: end, insertAt: nextEnd - (end - index) };
}

/** Navigation-pane search over headings + body (diacritics-folded). */
export function navigationSearch(entries: OutlineEntry[], query: string) {
  const fold = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const q = fold(query.trim());
  if (!q) return { headings: entries.filter((e) => e.level > 0), results: [] as OutlineEntry[] };
  return {
    headings: entries.filter((e) => e.level > 0 && fold(e.text).includes(q)),
    results: entries.filter((e) => fold(e.text).includes(q)),
  };
}

/** Estimated page breaks: one page per ~45 lines / 500 words. */
export function pageEstimates(entries: OutlineEntry[], wordsPerPage = 500) {
  const pages: Array<{ page: number; startIndex: number; heading: string }> = [];
  let words = 0;
  let page = 1;
  let startIndex = 0;
  let heading = '';
  for (const entry of entries) {
    if (entry.level === 1 && !heading) heading = entry.text;
    words += entry.text.split(/\s+/).filter(Boolean).length;
    if (words >= wordsPerPage) {
      pages.push({ page, startIndex, heading });
      page += 1;
      startIndex = entry.index + 1;
      heading = '';
      words = 0;
    }
  }
  pages.push({ page, startIndex, heading });
  return pages;
}

/** Split a word into syllable-ish chunks for Immersive Reader. */
export function syllableSplit(word: string): string[] {
  const clean = word.trim();
  if (clean.length <= 3) return clean ? [clean] : [];
  const parts = clean.match(
    /[^aeiouyáéíóúýäëïöüàèìòùâêîôû]*[aeiouyáéíóúýäëïöüàèìòùâêîôû]+(?:[^aeiouyáéíóúýäëïöüàèìòùâêîôû](?![aeiouyáéíóúýäëïöüàèìòùâêîôû]))?/gi,
  );
  return parts && parts.join('') === clean ? parts : [clean];
}

const POS_LEXICON: Record<string, string> = {
  the: 'article',
  a: 'article',
  an: 'article',
  and: 'conjunction',
  or: 'conjunction',
  but: 'conjunction',
  of: 'preposition',
  in: 'preposition',
  on: 'preposition',
  to: 'preposition',
  for: 'preposition',
  with: 'preposition',
  is: 'verb',
  are: 'verb',
  was: 'verb',
  be: 'verb',
  i: 'pronoun',
  you: 'pronoun',
  he: 'pronoun',
  she: 'pronoun',
  it: 'pronoun',
  we: 'pronoun',
  they: 'pronoun',
};

/** Heuristic part-of-speech tag for Immersive Reader highlighting. */
export function partOfSpeech(word: string): string {
  const w = word.toLowerCase().replace(/[^a-záéíóúýčďľňšťžäô]/g, '');
  if (!w) return 'other';
  if (POS_LEXICON[w]) return POS_LEXICON[w];
  if (/(ly|ne|ovo)$/.test(w) && w.length > 4) return 'adverb';
  if (/(ing|ed|es|s)$/.test(w) && w.length > 4) return 'verb';
  if (/(ous|ful|less|ive|al|ic|ný|ná|né)$/.test(w)) return 'adjective';
  return 'noun';
}

export function immersiveTransform(text: string, settings: ImmersiveSettings) {
  const words = text.split(/\s+/).filter(Boolean);
  return {
    words: words.map((word) => ({
      word,
      syllables: settings.syllables ? syllableSplit(word) : [word],
      pos: settings.partsOfSpeech ? partOfSpeech(word) : null,
      picture: settings.pictureDictionary ? word.toLowerCase().replace(/[^a-z]/g, '') : null,
    })),
    columnWidthCh: { narrow: 40, moderate: 65, wide: 90 }[settings.columnWidth],
    lineHeight: { normal: 1.5, loose: 1.9, 'very-loose': 2.3 }[settings.textSpacing],
    letterSpacingEm: settings.textSpacing === 'normal' ? 0 : 0.04,
  };
}

export function statusStats(input: {
  entries: OutlineEntry[];
  selectionIndex?: number;
  language?: string;
  trackChanges?: boolean;
  proofingIssues?: number;
  capsLock?: boolean;
  numLock?: boolean;
}) {
  const pages = pageEstimates(input.entries);
  const words = input.entries.reduce(
    (sum, e) => sum + e.text.split(/\s+/).filter(Boolean).length,
    0,
  );
  const sel = Math.min(
    Math.max(0, input.selectionIndex ?? 0),
    Math.max(0, input.entries.length - 1),
  );
  const page = [...pages].reverse().find((p) => p.startIndex <= sel)?.page ?? 1;
  const section = Math.max(1, input.entries.slice(0, sel + 1).filter((e) => e.level === 1).length);
  const line = sel + 1;
  const column = (input.entries[sel]?.text.length ?? 0) + 1;
  return {
    page,
    pages: pages.length,
    words,
    proofingIssues: input.proofingIssues ?? 0,
    language: input.language ?? 'en-GB',
    trackChanges: Boolean(input.trackChanges),
    section,
    line,
    column,
    capsLock: Boolean(input.capsLock),
    numLock: Boolean(input.numLock),
  };
}

/** Browse-object targets (block indexes) for a kind, from doc JSON. */
export function browseTargets(doc: unknown, kind: BrowseKind): number[] {
  const root = (doc && typeof doc === 'object' ? doc : {}) as DocNode;
  const blocks = root.type === 'doc' ? (root.content ?? []) : [root];
  const hasMark = (node: DocNode, mark: string): boolean =>
    JSON.stringify(node).includes(`"type":"${mark}"`);
  const out: number[] = [];
  blocks.forEach((block, index) => {
    const type = block.type ?? '';
    const match =
      kind === 'page'
        ? type === 'pageBreak' || index === 0
        : kind === 'section'
          ? type === 'sectionBreak' || (type === 'heading' && Number(block.attrs?.level) === 1)
          : kind === 'heading'
            ? type === 'heading'
            : kind === 'table'
              ? type === 'table'
              : kind === 'graphic'
                ? ['image', 'documentShape', 'documentDrawing', 'documentChart'].includes(type)
                : kind === 'comment'
                  ? hasMark(block, 'comment')
                  : kind === 'footnote'
                    ? hasMark(block, 'footnote') || type === 'footnote'
                    : kind === 'endnote'
                      ? hasMark(block, 'endnote') || type === 'endnote'
                      : kind === 'field'
                        ? hasMark(block, 'field') || type === 'field'
                        : hasMark(block, 'revision');
    if (match) out.push(index);
  });
  return out;
}

export function adjacentBrowseTarget(
  targets: number[],
  currentIndex: number,
  direction: -1 | 1,
): number | null {
  if (!targets.length) return null;
  if (direction === 1) return targets.find((t) => t > currentIndex) ?? targets[0] ?? null;
  return (
    [...targets].reverse().find((t) => t < currentIndex) ?? targets[targets.length - 1] ?? null
  );
}
