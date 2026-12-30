const t = (
  id: string,
  category: TermCategory,
  en: string,
  cs: string,
  sk: string,
): LocalizedTerm => ({ id, category, en, cs, sk });

export type VectorLocale = 'en' | 'cs' | 'sk';

export const VECTOR_LOCALES: VectorLocale[] = ['en', 'cs', 'sk'];

export type TermCategory = 'tool' | 'effect' | 'blend' | 'harmony' | 'template';

export interface LocalizedTerm {
  id: string;
  category: TermCategory;
  en: string;
  cs: string;
  sk: string;
}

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

export type VectorUnit = 'pt' | 'mm' | 'cm' | 'in' | 'px';

export const UNIT_TO_PT: Record<VectorUnit, number> = {
  pt: 1,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  px: 0.75,
};

export const QUOTES: Record<
  VectorLocale,
  { open: string; close: string; singleOpen: string; singleClose: string }
> = {
  en: { open: '“', close: '”', singleOpen: '‘', singleClose: '’' },
  cs: { open: '„', close: '“', singleOpen: '‚', singleClose: '‘' },
  sk: { open: '„', close: '“', singleOpen: '‚', singleClose: '‘' },
};

export const WORDLISTS: Record<VectorLocale, string[]> = {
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

export interface SpellFinding {
  word: string;
  index: number;
  suggestions: string[];
}

export const VOWELS = 'aeiouyáéíóúýäěůàèìòùâêîôûëïüÿæœ';

export const CS_SK_GLYPHS = 'čďěňřšťůžáíýéóúäľĺôŕ';

export const RTL_RANGES = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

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
