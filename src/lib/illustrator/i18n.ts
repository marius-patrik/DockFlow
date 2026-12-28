/**
 * Vector §25 Internationalisation EN/CS/SK (slice 31). Pure engine:
 * term catalogue, locale formatting/parsing, smart quotes, spelling and
 * hyphenation, diacritics coverage, collation, QWERTZ shortcut display,
 * language metadata, RTL detection, missing-translation reporting.
 */

export type VectorLocale = 'en' | 'cs' | 'sk';
export const VECTOR_LOCALES: VectorLocale[] = ['en', 'cs', 'sk'];

export function normalizeLocale(value: unknown): VectorLocale {
  if (typeof value !== 'string') return 'en';
  const base = value.toLowerCase().split(/[-_]/)[0];
  return base === 'cs' || base === 'sk' ? base : 'en';
}

export function bcp47(locale: VectorLocale): string {
  return locale === 'en' ? 'en-GB' : locale === 'cs' ? 'cs-CZ' : 'sk-SK';
}

// ---- Term catalogue -------------------------------------------------------

export type TermCategory = 'tool' | 'effect' | 'blend' | 'harmony' | 'template';
export interface LocalizedTerm {
  id: string;
  category: TermCategory;
  en: string;
  cs: string;
  sk: string;
}

const t = (
  id: string,
  category: TermCategory,
  en: string,
  cs: string,
  sk: string,
): LocalizedTerm => ({ id, category, en, cs, sk });

export const TERM_CATALOGUE: LocalizedTerm[] = [
  t('selection', 'tool', 'Selection', 'Výběr', 'Výber'),
  t('direct-selection', 'tool', 'Direct Selection', 'Přímý výběr', 'Priamy výber'),
  t('pen', 'tool', 'Pen', 'Pero', 'Pero'),
  t('curvature', 'tool', 'Curvature', 'Zakřivení', 'Zakrivenie'),
  t('type', 'tool', 'Type', 'Text', 'Text'),
  t('rectangle', 'tool', 'Rectangle', 'Obdélník', 'Obdĺžnik'),
  t('ellipse', 'tool', 'Ellipse', 'Elipsa', 'Elipsa'),
  t('paintbrush', 'tool', 'Paintbrush', 'Štětec', 'Štetec'),
  t('pencil', 'tool', 'Pencil', 'Tužka', 'Ceruzka'),
  t('eraser', 'tool', 'Eraser', 'Guma', 'Guma'),
  t('eyedropper', 'tool', 'Eyedropper', 'Kapátko', 'Kvapkadlo'),
  t('gradient', 'tool', 'Gradient', 'Přechod', 'Prechod'),
  t('mesh', 'tool', 'Mesh', 'Síť', 'Sieť'),
  t('zoom', 'tool', 'Zoom', 'Lupa', 'Lupa'),
  t('hand', 'tool', 'Hand', 'Ruka', 'Ruka'),
  t('artboard', 'tool', 'Artboard', 'Kreslicí plátno', 'Kresliace plátno'),
  t('drop-shadow', 'effect', 'Drop Shadow', 'Vržený stín', 'Vrhnutý tieň'),
  t('inner-glow', 'effect', 'Inner Glow', 'Vnitřní záře', 'Vnútorná žiara'),
  t('outer-glow', 'effect', 'Outer Glow', 'Vnější záře', 'Vonkajšia žiara'),
  t('feather', 'effect', 'Feather', 'Prolnutí okrajů', 'Prelínanie okrajov'),
  t('gaussian-blur', 'effect', 'Gaussian Blur', 'Gaussovské rozostření', 'Gaussovské rozostrenie'),
  t('roughen', 'effect', 'Roughen', 'Zdrsnit', 'Zdrsniť'),
  t('twist', 'effect', 'Twist', 'Zkroutit', 'Skrútiť'),
  t('warp', 'effect', 'Warp', 'Deformovat', 'Deformovať'),
  t('normal', 'blend', 'Normal', 'Normální', 'Normálny'),
  t('multiply', 'blend', 'Multiply', 'Násobit', 'Násobiť'),
  t('screen', 'blend', 'Screen', 'Závoj', 'Závoj'),
  t('overlay', 'blend', 'Overlay', 'Překrýt', 'Prekryť'),
  t('soft-light', 'blend', 'Soft Light', 'Měkké světlo', 'Mäkké svetlo'),
  t('hard-light', 'blend', 'Hard Light', 'Tvrdé světlo', 'Tvrdé svetlo'),
  t('difference', 'blend', 'Difference', 'Rozdíl', 'Rozdiel'),
  t('luminosity', 'blend', 'Luminosity', 'Světlost', 'Svetlosť'),
  t('complementary', 'harmony', 'Complementary', 'Doplňkové', 'Doplnkové'),
  t('analogous', 'harmony', 'Analogous', 'Analogické', 'Analogické'),
  t('triadic', 'harmony', 'Triadic', 'Trojúhelníkové', 'Trojuholníkové'),
  t(
    'split-complementary',
    'harmony',
    'Split Complementary',
    'Rozdělené doplňkové',
    'Rozdelené doplnkové',
  ),
  t('monochromatic', 'harmony', 'Monochromatic', 'Monochromatické', 'Monochromatické'),
  t('a4-print', 'template', 'A4 Print', 'A4 tisk', 'A4 tlač'),
  t('web-banner', 'template', 'Web Banner', 'Webový banner', 'Webový banner'),
  t('business-card', 'template', 'Business Card', 'Vizitka', 'Vizitka'),
  t('poster', 'template', 'Poster', 'Plakát', 'Plagát'),
];

export interface TermLookup {
  id: string;
  text: string;
  locale: VectorLocale;
  fellBack: boolean;
}

export function lookupTerm(id: string, locale: VectorLocale): TermLookup {
  const term = TERM_CATALOGUE.find((entry) => entry.id === id);
  if (!term) return { id, text: id, locale, fellBack: true };
  const text = term[locale];
  return { id, text: text || term.en, locale, fellBack: !text };
}

/** Dev-mode report: every catalogue entry missing a CS/SK string. */
export function missingTranslations(
  catalogue: LocalizedTerm[] = TERM_CATALOGUE,
): { id: string; locale: VectorLocale }[] {
  const missing: { id: string; locale: VectorLocale }[] = [];
  for (const term of catalogue) {
    for (const locale of VECTOR_LOCALES) {
      if (!term[locale]?.trim()) missing.push({ id: term.id, locale });
    }
  }
  return missing;
}

/** User content is never auto-translated; only catalogue ids localise. */
export function localizeName(name: string, locale: VectorLocale): string {
  const term = TERM_CATALOGUE.find((entry) => entry.id === name);
  return term ? term[locale] || term.en : name;
}

// ---- Number / date / unit formatting and parsing --------------------------

export function formatNumber(value: number, locale: VectorLocale, fractionDigits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(bcp47(locale), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatDate(iso: string, locale: VectorLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(bcp47(locale), { dateStyle: 'medium' }).format(date);
}

export type VectorUnit = 'pt' | 'mm' | 'cm' | 'in' | 'px';
const UNIT_TO_PT: Record<VectorUnit, number> = {
  pt: 1,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  px: 0.75,
};

export function formatMeasurement(points: number, unit: VectorUnit, locale: VectorLocale): string {
  const value = points / UNIT_TO_PT[unit];
  const gap = locale === 'en' ? ' ' : ' ';
  return `${formatNumber(value, locale)}${gap}${unit}`;
}

/** Parses "12,5 mm", "12.5mm", "1 234,5 pt" — both separators, any locale. */
export function parseMeasurement(
  text: string,
  defaultUnit: VectorUnit = 'pt',
): { points: number; unit: VectorUnit; value: number } | null {
  if (typeof text !== 'string') return null;
  const match = text
    .trim()
    .replace(/[  ]/g, ' ')
    .match(/^([+-]?[\d\s.,]+)\s*(pt|mm|cm|in|px)?$/i);
  if (!match) return null;
  let numeric = (match[1] ?? '').replace(/\s/g, '');
  const lastComma = numeric.lastIndexOf(',');
  const lastDot = numeric.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // Later separator is decimal, earlier is grouping.
    numeric =
      lastComma > lastDot
        ? numeric.replace(/\./g, '').replace(',', '.')
        : numeric.replace(/,/g, '');
  } else if (lastComma >= 0) {
    numeric = numeric.replace(',', '.');
  }
  const value = Number(numeric);
  if (!Number.isFinite(value)) return null;
  const unit = (match[2]?.toLowerCase() as VectorUnit | undefined) ?? defaultUnit;
  return { points: value * UNIT_TO_PT[unit], unit, value };
}

// ---- Smart quotes and punctuation -----------------------------------------

const QUOTES: Record<
  VectorLocale,
  { open: string; close: string; singleOpen: string; singleClose: string }
> = {
  en: { open: '“', close: '”', singleOpen: '‘', singleClose: '’' },
  cs: { open: '„', close: '“', singleOpen: '‚', singleClose: '‘' },
  sk: { open: '„', close: '“', singleOpen: '‚', singleClose: '‘' },
};

export function smartQuotes(text: string, locale: VectorLocale): string {
  const q = QUOTES[locale];
  let doubleOpen = true;
  let singleOpen = true;
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      out += doubleOpen ? q.open : q.close;
      doubleOpen = !doubleOpen;
    } else if (ch === "'") {
      const prev = text[i - 1] ?? '';
      const next = text[i + 1] ?? '';
      if (/[\p{L}\p{N}]/u.test(prev) && /[\p{L}\p{N}]/u.test(next)) {
        out += q.singleClose; // apostrophe inside a word
      } else {
        out += singleOpen ? q.singleOpen : q.singleClose;
        singleOpen = !singleOpen;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

/** CS/SK: non-breaking space before % and units; EN keeps tight %. */
export function punctuationSpacing(text: string, locale: VectorLocale): string {
  if (locale === 'en') return text.replace(/(\d)\s+%/g, '$1%');
  return text.replace(/(\d)\s*%/g, '$1 %').replace(/(\d)\s*(mm|cm|pt|px|kg|g|km|m)\b/g, '$1 $2');
}

// ---- Spelling and hyphenation ----------------------------------------------

const WORDLISTS: Record<VectorLocale, string[]> = {
  en: 'the and for with this that from have will colour design document layer text image shape path stroke fill gradient print export file page artboard vector graphic'.split(
    ' ',
  ),
  cs: 'a je se na to v z s o u i k do po za jak ale pro při barva návrh dokument vrstva text obrázek tvar cesta tah výplň přechod tisk export soubor stránka grafika český slovenský'.split(
    ' ',
  ),
  sk: 'a je sa na to v z s o u i k do po za ako ale pre pri farba návrh dokument vrstva text obrázok tvar cesta ťah výplň prechod tlač export súbor strana grafika slovenský český'.split(
    ' ',
  ),
};

function editDistance(a: string, b: string): number {
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [
    i,
    ...Array.from({ length: b.length }, () => 0),
  ]);
  const firstRow = rows[0] ?? [];
  for (let j = 0; j <= b.length; j += 1) firstRow[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    const row = rows[i] ?? [];
    const prevRow = rows[i - 1] ?? [];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(
        (prevRow[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (prevRow[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return rows[a.length]?.[b.length] ?? 0;
}

export interface SpellFinding {
  word: string;
  index: number;
  suggestions: string[];
}

export function spellCheck(
  text: string,
  locale: VectorLocale,
  extraWords: string[] = [],
): SpellFinding[] {
  const dictionary = new Set([...WORDLISTS[locale], ...extraWords.map((w) => w.toLowerCase())]);
  const findings: SpellFinding[] = [];
  for (const match of text.matchAll(/[\p{L}][\p{L}'’-]*/gu)) {
    const word = match[0];
    const lower = word.toLowerCase();
    if (dictionary.has(lower) || /^\p{Lu}/u.test(word)) continue;
    const suggestions = [...dictionary]
      .map((candidate) => ({ candidate, distance: editDistance(lower, candidate) }))
      .filter(({ distance }) => distance <= 2)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3)
      .map(({ candidate }) => candidate);
    findings.push({ word, index: match.index ?? 0, suggestions });
  }
  return findings;
}

const VOWELS = 'aeiouyáéíóúýäěůàèìòùâêîôûëïüÿæœ';

/** Syllable hyphenation points (indices after which a break may occur). */
export function hyphenationPoints(word: string, locale: VectorLocale): number[] {
  void locale; // EN/CS/SK share the vowel-group rule at this depth
  const lower = word.toLowerCase();
  if (lower.length < 5) return [];
  const points: number[] = [];
  let seenVowel = false;
  for (let i = 2; i < lower.length - 2; i += 1) {
    const prev = lower[i - 1];
    const here = lower[i];
    if (prev === undefined || here === undefined) continue;
    if (VOWELS.includes(prev)) seenVowel = true;
    // Break before a consonant that starts the next syllable (V-CV).
    if (seenVowel && !VOWELS.includes(here) && VOWELS.includes(lower[i + 1] ?? '')) {
      if (points.length === 0 || i - (points[points.length - 1] ?? 0) >= 2) points.push(i);
      seenVowel = false;
    }
  }
  return points;
}

export function hyphenate(word: string, locale: VectorLocale): string {
  const points = hyphenationPoints(word, locale);
  if (points.length === 0) return word;
  let out = '';
  let last = 0;
  for (const point of points) {
    out += `${word.slice(last, point)}-`;
    last = point;
  }
  return out + word.slice(last);
}

// ---- Diacritics, collation, shortcuts, metadata, RTL ------------------------

export const CS_SK_GLYPHS = 'čďěňřšťůžáíýéóúäľĺôŕ';

export function diacriticsCoverage(text: string): {
  present: string[];
  missingFromSample: string[];
  hasDiacritics: boolean;
} {
  const present = [...CS_SK_GLYPHS].filter((glyph) => text.toLowerCase().includes(glyph));
  return {
    present,
    missingFromSample: [...CS_SK_GLYPHS].filter((glyph) => !present.includes(glyph)),
    hasDiacritics: present.length > 0,
  };
}

export function fontFallbackChain(family: string, locale: VectorLocale): string[] {
  const chain = [family, 'Inter', 'Noto Sans', 'system-ui', 'sans-serif'];
  if (locale !== 'en') chain.splice(1, 0, 'Noto Sans');
  return [...new Set(chain.filter(Boolean))];
}

export function collate(names: string[], locale: VectorLocale): string[] {
  const collator = new Intl.Collator(bcp47(locale), { numeric: true, sensitivity: 'base' });
  return [...names].sort(collator.compare);
}

/** QWERTZ display: Y/Z swap on CS/SK layouts; binding itself unchanged. */
export function shortcutDisplay(shortcut: string, locale: VectorLocale): string {
  if (locale === 'en') return shortcut;
  return shortcut
    .split('+')
    .map((part) => {
      const trimmed = part.trim();
      if (/^y$/i.test(trimmed)) return 'Z';
      if (/^z$/i.test(trimmed)) return 'Y';
      return trimmed;
    })
    .join('+');
}

export function languageMetadata(locale: VectorLocale): {
  pdfLang: string;
  svgLang: string;
  dcLanguage: string;
} {
  const tag = bcp47(locale);
  return { pdfLang: tag, svgLang: tag, dcLanguage: tag };
}

const RTL_RANGES = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
export function textDirection(text: string): 'ltr' | 'rtl' | 'mixed' {
  const rtl = (text.match(new RegExp(RTL_RANGES, 'g')) ?? []).length;
  const ltr = (text.match(/[A-Za-zÀ-ž]/g) ?? []).length;
  if (rtl > 0 && ltr > 0) return 'mixed';
  return rtl > 0 ? 'rtl' : 'ltr';
}

export const I18N_CATALOGUE = [
  { id: 'terms', label: 'Tool/effect/blend/harmony names EN/CS/SK with EN fallback' },
  { id: 'format', label: 'Number/date/unit formatting, decimal comma CS/SK' },
  { id: 'parse', label: 'Measurement parsing, both decimal separators' },
  { id: 'quotes', label: 'Smart quotes EN “ ” / CS/SK „ “ + punctuation spacing' },
  { id: 'spell', label: 'Spelling dictionaries EN/CS/SK with suggestions' },
  { id: 'hyphenate', label: 'Hyphenation syllable points EN/CS/SK' },
  { id: 'diacritics', label: 'CS/SK glyph coverage + font fallback chain' },
  { id: 'collate', label: 'Locale collation for swatches/layers/fonts' },
  { id: 'shortcut', label: 'QWERTZ shortcut display, bindings unchanged' },
  { id: 'metadata', label: 'PDF/SVG language metadata from document language' },
  { id: 'rtl', label: 'RTL/complex-script detection independent of UI language' },
  { id: 'missing', label: 'Missing-translation fallback + dev-mode report' },
];
