import type {
  HeaderFooterConfig,
  HeaderFooterVariant,
  HeaderFooterZones,
  PageNumberFormat,
  PageNumberSettings,
  PageSetup,
} from '@dockflow/lib/document-types';

/**
 * Insert > Header & Footer engine (.agents/requirements/document-header-footer.md):
 * gallery presets, junk-repair normalisation, page-number formatting,
 * per-page variant resolution with field tokens, and Typst clause
 * generation. Pure — the panel, the server procedures (auto-MCP) and
 * the Typst preamble all run this same code.
 */

export const EMPTY_ZONES: HeaderFooterZones = { left: '', center: '', right: '' };

export const DEFAULT_PAGE_NUMBER: PageNumberSettings = {
  enabled: true,
  position: 'bottom',
  alignment: 'center',
  format: 'decimal',
  startAt: null,
  chapter: false,
  chapterSeparator: '-',
};

export const ZONE_MAX = 500;
export const POSITIONS = ['top', 'bottom', 'margin-left', 'margin-right'] as const;
export const ALIGNMENTS = ['left', 'center', 'right'] as const;
export const FORMATS = [
  'decimal',
  'roman-lower',
  'roman-upper',
  'letter-lower',
  'letter-upper',
] as const;
export const SEPARATORS = ['-', '.', ':', '–'] as const;

function zoneText(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, ZONE_MAX) : '';
}

function normalizeZones(value: unknown): HeaderFooterZones {
  if (!value || typeof value !== 'object') return { ...EMPTY_ZONES };
  const raw = value as Partial<HeaderFooterZones>;
  return { left: zoneText(raw.left), center: zoneText(raw.center), right: zoneText(raw.right) };
}

function normalizeVariant(value: unknown): HeaderFooterVariant {
  const raw = value && typeof value === 'object' ? (value as Partial<HeaderFooterVariant>) : {};
  return { header: normalizeZones(raw.header), footer: normalizeZones(raw.footer) };
}

function normalizePageNumber(value: unknown, legacyEnabled: boolean): PageNumberSettings {
  const raw = value && typeof value === 'object' ? (value as Partial<PageNumberSettings>) : {};
  const startAt =
    typeof raw.startAt === 'number' && Number.isFinite(raw.startAt)
      ? Math.min(9999, Math.max(1, Math.round(raw.startAt)))
      : null;
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : legacyEnabled,
    position: POSITIONS.includes(raw.position as never)
      ? (raw.position as PageNumberSettings['position'])
      : DEFAULT_PAGE_NUMBER.position,
    alignment: ALIGNMENTS.includes(raw.alignment as never)
      ? (raw.alignment as PageNumberSettings['alignment'])
      : DEFAULT_PAGE_NUMBER.alignment,
    format: FORMATS.includes(raw.format as never)
      ? (raw.format as PageNumberFormat)
      : DEFAULT_PAGE_NUMBER.format,
    startAt,
    chapter: raw.chapter === true,
    chapterSeparator: SEPARATORS.includes(raw.chapterSeparator as never)
      ? (raw.chapterSeparator as PageNumberSettings['chapterSeparator'])
      : DEFAULT_PAGE_NUMBER.chapterSeparator,
  };
}

/**
 * Normalise a persisted/submitted config, deriving zones from the
 * legacy centre strings when no config was ever stored.
 */
export function normalizeHeaderFooter(
  value: unknown,
  legacy?: { header: string; footer: string; pageNumbers: boolean },
): HeaderFooterConfig {
  const raw = value && typeof value === 'object' ? (value as Partial<HeaderFooterConfig>) : null;
  if (!raw) {
    return {
      header: { ...EMPTY_ZONES, center: zoneText(legacy?.header) },
      footer: { ...EMPTY_ZONES, center: zoneText(legacy?.footer) },
      differentFirstPage: false,
      firstPage: normalizeVariant(null),
      differentOddEven: false,
      evenPage: normalizeVariant(null),
      linkToPrevious: true,
      pageNumber: normalizePageNumber(null, legacy?.pageNumbers !== false),
    };
  }
  return {
    header: normalizeZones(raw.header),
    footer: normalizeZones(raw.footer),
    differentFirstPage: raw.differentFirstPage === true,
    firstPage: normalizeVariant(raw.firstPage),
    differentOddEven: raw.differentOddEven === true,
    evenPage: normalizeVariant(raw.evenPage),
    linkToPrevious: raw.linkToPrevious !== false,
    pageNumber: normalizePageNumber(raw.pageNumber, legacy?.pageNumbers !== false),
  };
}

/** The effective config for a page setup (stored or legacy-derived). */
export function headerFooterConfig(setup: PageSetup): HeaderFooterConfig {
  return normalizeHeaderFooter(setup.headerFooter, setup);
}

/** Write a config into a page setup, syncing the legacy summary fields. */
export function withHeaderFooter<T extends PageSetup>(setup: T, config: HeaderFooterConfig): T {
  const normalized = normalizeHeaderFooter(config, setup);
  return {
    ...setup,
    headerFooter: normalized,
    header: normalized.header.center,
    footer: normalized.footer.center,
    pageNumbers: normalized.pageNumber.enabled,
  };
}

// ---------------------------------------------------------------------------
// Galleries
// ---------------------------------------------------------------------------

export interface HeaderFooterGalleryEntry {
  id: string;
  label: string;
  zones: HeaderFooterZones;
}

export const HEADER_GALLERY: HeaderFooterGalleryEntry[] = [
  { id: 'blank', label: 'Blank', zones: { ...EMPTY_ZONES } },
  { id: 'title-center', label: 'Title centred', zones: { ...EMPTY_ZONES, center: '{title}' } },
  {
    id: 'title-date',
    label: 'Title and date',
    zones: { left: '{title}', center: '', right: '{date}' },
  },
  {
    id: 'author-title',
    label: 'Author and title',
    zones: { left: '{author}', center: '{title}', right: '' },
  },
  {
    id: 'chapter-page',
    label: 'Chapter and page',
    zones: { left: '{chapter}', center: '', right: '{page}' },
  },
  {
    id: 'title-page',
    label: 'Title and page',
    zones: { left: '{title}', center: '', right: '{page}' },
  },
];

export const FOOTER_GALLERY: HeaderFooterGalleryEntry[] = [
  { id: 'blank', label: 'Blank', zones: { ...EMPTY_ZONES } },
  { id: 'page-center', label: 'Page centred', zones: { ...EMPTY_ZONES, center: '{page}' } },
  {
    id: 'page-of-pages',
    label: 'Page X of Y',
    zones: { ...EMPTY_ZONES, center: '{page} / {pages}' },
  },
  {
    id: 'title-page',
    label: 'Title and page',
    zones: { left: '{title}', center: '', right: '{page}' },
  },
  {
    id: 'date-page',
    label: 'Date and page',
    zones: { left: '{date}', center: '', right: '{page}' },
  },
  {
    id: 'author-page',
    label: 'Author and page',
    zones: { left: '{author}', center: '', right: '{page}' },
  },
];

export interface PageNumberGalleryEntry {
  id: string;
  label: string;
  pageNumber: Partial<PageNumberSettings>;
}

export const PAGE_NUMBER_GALLERY: PageNumberGalleryEntry[] = [
  {
    id: 'bottom-center',
    label: 'Bottom centre',
    pageNumber: { position: 'bottom', alignment: 'center', format: 'decimal' },
  },
  {
    id: 'bottom-right',
    label: 'Bottom right',
    pageNumber: { position: 'bottom', alignment: 'right', format: 'decimal' },
  },
  {
    id: 'top-right',
    label: 'Top right',
    pageNumber: { position: 'top', alignment: 'right', format: 'decimal' },
  },
  {
    id: 'top-center-roman',
    label: 'Top centre, roman',
    pageNumber: { position: 'top', alignment: 'center', format: 'roman-lower' },
  },
  {
    id: 'margin-left',
    label: 'Left margin',
    pageNumber: { position: 'margin-left', alignment: 'center', format: 'decimal' },
  },
  {
    id: 'margin-right',
    label: 'Right margin',
    pageNumber: { position: 'margin-right', alignment: 'center', format: 'decimal' },
  },
];

export function applyHeaderGallery(
  config: HeaderFooterConfig,
  entryId: string,
): HeaderFooterConfig {
  const entry = HEADER_GALLERY.find((item) => item.id === entryId);
  return entry ? { ...config, header: { ...entry.zones } } : config;
}

export function applyFooterGallery(
  config: HeaderFooterConfig,
  entryId: string,
): HeaderFooterConfig {
  const entry = FOOTER_GALLERY.find((item) => item.id === entryId);
  return entry ? { ...config, footer: { ...entry.zones } } : config;
}

export function applyPageNumberGallery(
  config: HeaderFooterConfig,
  entryId: string,
): HeaderFooterConfig {
  const entry = PAGE_NUMBER_GALLERY.find((item) => item.id === entryId);
  return entry
    ? { ...config, pageNumber: { ...config.pageNumber, ...entry.pageNumber, enabled: true } }
    : config;
}

export function removeHeader(config: HeaderFooterConfig): HeaderFooterConfig {
  return {
    ...config,
    header: { ...EMPTY_ZONES },
    firstPage: { ...config.firstPage, header: { ...EMPTY_ZONES } },
    evenPage: { ...config.evenPage, header: { ...EMPTY_ZONES } },
  };
}

export function removeFooter(config: HeaderFooterConfig): HeaderFooterConfig {
  return {
    ...config,
    footer: { ...EMPTY_ZONES },
    firstPage: { ...config.firstPage, footer: { ...EMPTY_ZONES } },
    evenPage: { ...config.evenPage, footer: { ...EMPTY_ZONES } },
  };
}

export function removePageNumbers(config: HeaderFooterConfig): HeaderFooterConfig {
  return { ...config, pageNumber: { ...config.pageNumber, enabled: false } };
}

// ---------------------------------------------------------------------------
// Page-number formatting + resolution
// ---------------------------------------------------------------------------

export const ROMAN: Array<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function formatPageNumber(
  value: number,
  format: PageNumberFormat,
  chapter?: { number: number; separator: string } | undefined,
): string {
  const page = Math.max(1, Math.round(value));
  let text: string;
  if (format === 'roman-lower' || format === 'roman-upper') {
    let rest = page;
    let roman = '';
    for (const [amount, glyph] of ROMAN) {
      while (rest >= amount) {
        roman += glyph;
        rest -= amount;
      }
    }
    text = format === 'roman-lower' ? roman.toLowerCase() : roman;
  } else if (format === 'letter-lower' || format === 'letter-upper') {
    let rest = page;
    let letters = '';
    while (rest > 0) {
      rest -= 1;
      letters = String.fromCharCode(65 + (rest % 26)) + letters;
      rest = Math.floor(rest / 26);
    }
    text = format === 'letter-lower' ? letters.toLowerCase() : letters;
  } else {
    text = String(page);
  }
  return chapter ? `${chapter.number}${chapter.separator}${text}` : text;
}

export interface HeaderFooterContext {
  /** Physical page (1-based) — variant selection uses this. */
  page: number;
  totalPages?: number | undefined;
  title?: string | undefined;
  author?: string | undefined;
  chapterTitle?: string | undefined;
  chapterNumber?: number | undefined;
  date?: Date | undefined;
  locale?: string | undefined;
}

export interface ResolvedHeaderFooter {
  variant: 'primary' | 'first' | 'even';
  header: HeaderFooterZones;
  footer: HeaderFooterZones;
  /** Formatted number for margin positions; '' otherwise. */
  marginPageNumber: string;
  marginSide: 'left' | 'right' | null;
}

/** Displayed page number for a physical page (startAt offset applied). */
export function displayedPageNumber(config: HeaderFooterConfig, physicalPage: number): number {
  const start = config.pageNumber.startAt;
  return start === null ? physicalPage : start + physicalPage - 1;
}

function renderTokens(
  text: string,
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): string {
  const date = context.date ?? new Date();
  const locale = context.locale ?? 'en-GB';
  const chapter =
    config.pageNumber.chapter && context.chapterNumber
      ? { number: context.chapterNumber, separator: config.pageNumber.chapterSeparator }
      : undefined;
  const values: Record<string, string> = {
    page: formatPageNumber(
      displayedPageNumber(config, context.page),
      config.pageNumber.format,
      chapter,
    ),
    pages: formatPageNumber(
      (config.pageNumber.startAt ?? 1) + (context.totalPages ?? context.page) - 1,
      config.pageNumber.format,
    ),
    title: context.title ?? '',
    author: context.author ?? '',
    chapter: context.chapterTitle ?? '',
    date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date),
    time: new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date),
  };
  return text.replace(
    /\{(page|pages|title|author|chapter|date|time)\}/g,
    (_m, key: string) => values[key] ?? '',
  );
}

function renderZones(
  zones: HeaderFooterZones,
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): HeaderFooterZones {
  return {
    left: renderTokens(zones.left, config, context),
    center: renderTokens(zones.center, config, context),
    right: renderTokens(zones.right, config, context),
  };
}

export function resolveHeaderFooter(
  config: HeaderFooterConfig,
  context: HeaderFooterContext,
): ResolvedHeaderFooter {
  const variant: ResolvedHeaderFooter['variant'] =
    context.page === 1 && config.differentFirstPage
      ? 'first'
      : context.page % 2 === 0 && config.differentOddEven
        ? 'even'
        : 'primary';
  const source: HeaderFooterVariant =
    variant === 'first'
      ? config.firstPage
      : variant === 'even'
        ? config.evenPage
        : { header: config.header, footer: config.footer };
  const header = renderZones(source.header, config, context);
  const footer = renderZones(source.footer, config, context);
  const settings = config.pageNumber;
  let marginPageNumber = '';
  let marginSide: ResolvedHeaderFooter['marginSide'] = null;
  if (settings.enabled) {
    const chapter =
      settings.chapter && context.chapterNumber
        ? { number: context.chapterNumber, separator: settings.chapterSeparator }
        : undefined;
    const number = formatPageNumber(
      displayedPageNumber(config, context.page),
      settings.format,
      chapter,
    );
    if (
      variant === 'primary' &&
      (settings.position === 'margin-left' || settings.position === 'margin-right')
    ) {
      marginPageNumber = number;
      marginSide = settings.position === 'margin-left' ? 'left' : 'right';
    } else if (variant === 'primary') {
      // Word: the automatic number lives in the primary header/footer;
      // first/even variants carry it only via an explicit {page} token.
      const zones = settings.position === 'top' ? header : footer;
      const existing = zones[settings.alignment];
      // A {page} token already in the zone is the number; don't double it.
      const raw = (settings.position === 'top' ? source.header : source.footer)[settings.alignment];
      if (!raw.includes('{page}')) {
        zones[settings.alignment] = existing ? `${existing} · ${number}` : number;
      }
    }
  }
  return { variant, header, footer, marginPageNumber, marginSide };
}

// ---------------------------------------------------------------------------
// Typst emission
// ---------------------------------------------------------------------------

export const TYPST_PATTERNS: Record<PageNumberFormat, string> = {
  decimal: '1',
  'roman-lower': 'i',
  'roman-upper': 'I',
  'letter-lower': 'a',
  'letter-upper': 'A',
};

function typstZoneContent(
  text: string,
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
): string {
  const pattern = TYPST_PATTERNS[config.pageNumber.format];
  const chapterPrefix = config.pageNumber.chapter
    ? `#counter(heading).display("1")${config.pageNumber.chapterSeparator}`
    : '';
  return text
    .split(/(\{(?:page|pages|title|author|chapter|date|time)\})/g)
    .map((part) => {
      switch (part) {
        case '{page}':
          return `${chapterPrefix}#counter(page).display("${pattern}")`;
        case '{pages}':
          return `#numbering("${pattern}", counter(page).final().first())`;
        case '{date}':
          return '#datetime.today().display()';
        case '{time}':
          return '#datetime.today().display("[hour]:[minute]")';
        case '{title}':
        case '{author}':
        case '{chapter}':
          // Document metadata tokens have no Typst counter; the panel
          // preview resolves them, export keeps the literal token out.
          return '';
        default:
          return escapeText(part);
      }
    })
    .join('');
}

function typstZones(
  zones: HeaderFooterZones,
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
  pageNumberHere: boolean,
): string {
  const rendered = { ...zones };
  if (pageNumberHere && config.pageNumber.enabled) {
    const alignment = config.pageNumber.alignment;
    if (!rendered[alignment].includes('{page}')) {
      rendered[alignment] = rendered[alignment] ? `${rendered[alignment]} · {page}` : '{page}';
    }
  }
  if (!rendered.left && !rendered.center && !rendered.right) return '[]';
  const cell = (alignment: string, text: string) =>
    `align(${alignment})[${typstZoneContent(text, config, escapeText)}]`;
  return `grid(columns: (1fr, auto, 1fr), ${cell('left', rendered.left)}, ${cell('center', rendered.center)}, ${cell('right', rendered.right)})`;
}

function typstVariant(
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
  kind: 'header' | 'footer',
): string {
  const position = config.pageNumber.position;
  const numberHere =
    (kind === 'header' && position === 'top') || (kind === 'footer' && position === 'bottom');
  const primary = typstZones(config[kind], config, escapeText, numberHere);
  const branches: Array<{ condition: string; content: string }> = [];
  if (config.differentFirstPage) {
    branches.push({
      condition: 'here().page() == 1',
      content: typstZones(config.firstPage[kind], config, escapeText, false),
    });
  }
  if (config.differentOddEven) {
    branches.push({
      condition: 'calc.even(here().page())',
      content: typstZones(config.evenPage[kind], config, escapeText, false),
    });
  }
  if (!branches.length) return `context ${primary}`;
  const chain = branches
    .map((branch) => `if ${branch.condition} { ${branch.content} }`)
    .join(' else ');
  return `context { ${chain} else { ${primary} } }`;
}

/**
 * Typst `#set page(…)` header/footer clauses plus an optional
 * page-counter start line. Margin page numbers ride in the header
 * grid's outer zone (Typst has no margin content area).
 */
export function headerFooterTypst(
  config: HeaderFooterConfig,
  escapeText: (text: string) => string,
): { clauses: string; counterStart: string } {
  const marginConfig: HeaderFooterConfig =
    config.pageNumber.enabled &&
    (config.pageNumber.position === 'margin-left' || config.pageNumber.position === 'margin-right')
      ? {
          ...config,
          pageNumber: {
            ...config.pageNumber,
            position: 'top',
            alignment: config.pageNumber.position === 'margin-left' ? 'left' : 'right',
          },
        }
      : config;
  const header = typstVariant(marginConfig, escapeText, 'header');
  const footer = typstVariant(marginConfig, escapeText, 'footer');
  return {
    clauses: `header: ${header}, footer: ${footer},`,
    counterStart:
      config.pageNumber.startAt === null
        ? ''
        : `#counter(page).update(${config.pageNumber.startAt})`,
  };
}
