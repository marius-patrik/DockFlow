/** Part 1 of 2 — split from ../slide-review.ts; entry re-exports all parts. */
import { addComment, commentCounts, deleteComment } from '../slide-comments-text';
import {
  type SlideDeck,
  type SlideReviewSettings,
  slideReviewSettingsSchema,
} from '../slide-model';

export function normalizeReviewSettings(
  raw: Partial<SlideReviewSettings> | undefined,
): SlideReviewSettings {
  const parsed = slideReviewSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : slideReviewSettingsSchema.parse({});
}

export const REVIEW_LANGUAGES = ['en', 'cs', 'sk', 'de', 'fr', 'es'] as const;

export function reviewCatalogue() {
  return {
    languages: [...REVIEW_LANGUAGES],
    revisionKinds: ['insertion', 'deletion', 'formatting', 'slide'],
    editorChecks: ['spelling', 'grammar', 'clarity', 'conciseness', 'formality'],
    accessibilityLevels: ['error', 'warning', 'tip'],
  };
}

/* ---------------- text harvest ---------------- */

export interface ReviewText {
  slideIndex: number;
  slideId: string;
  shapeId: string;
  source: 'shape' | 'notes';
  text: string;
}

export function reviewTexts(deck: SlideDeck): ReviewText[] {
  const out: ReviewText[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    for (const shape of slide.shapes) {
      if (shape.text.trim())
        out.push({
          slideIndex,
          slideId: slide.id,
          shapeId: shape.id,
          source: 'shape',
          text: shape.text,
        });
      if (shape.table)
        for (const row of shape.table.rows)
          for (const cell of row)
            if (cell.trim())
              out.push({
                slideIndex,
                slideId: slide.id,
                shapeId: shape.id,
                source: 'shape',
                text: cell,
              });
    }
    if (slide.notes.trim())
      out.push({ slideIndex, slideId: slide.id, shapeId: '', source: 'notes', text: slide.notes });
  });
  return out;
}

export function reviewWords(text: string): string[] {
  return text.match(/[\p{L}][\p{L}'’-]*/gu) ?? [];
}

/* ---------------- spelling ---------------- */

export const COMMON_WORDS = new Set(
  (
    'the of and a an in is are was were be been to for with on at by from as it its this that these those i you he she we they ' +
    'slide slides presentation title content text image chart table shape shapes design layout theme colour color background ' +
    'welcome introduction overview summary agenda goals goal results result data analysis growth revenue market product products ' +
    'customer customers team project projects plan planning strategy business sales marketing development research review ' +
    'thank thanks questions question contact information example examples first second third new next previous final ' +
    'about above after again all also any because before between both but can could did do does down during each few ' +
    'good great has have how if into just like more most not now only or other our out over own same should so some ' +
    'such than then there through too under until up very what when where which while who will with would year years ' +
    'hello world today tomorrow yesterday morning afternoon evening please note notes speaker record recording show ' +
    'click add insert delete remove edit change create open save close file view home insert draw transitions animations ' +
    'one two three four five six seven eight nine ten percent total average increase decrease change changes key main ' +
    'important focus future past present current report reports meeting meetings decision decisions action actions step steps'
  ).split(' '),
);

export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i]![j] = Math.min(
        (dp[i - 1] ?? [])[j] + 1,
        (dp[i] ?? [])[j - 1] + 1,
        (dp[i - 1] ?? [])[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return (dp[a.length] ?? [])[b.length];
}

export function spellingSuggestions(word: string): string[] {
  const w = word.toLowerCase();
  return [...COMMON_WORDS]
    .map((c) => ({ c, d: editDistance(w, c) }))
    .filter((x) => x.d <= 2)
    .sort((a, b) => a.d - b.d || a.c.localeCompare(b.c))
    .slice(0, 5)
    .map((x) => x.c);
}

export interface SpellingIssue {
  word: string;
  slideIndex: number;
  shapeId: string;
  source: 'shape' | 'notes';
  suggestions: string[];
}

export function checkSpelling(deck: SlideDeck): SpellingIssue[] {
  const s = normalizeReviewSettings(deck.reviewSettings);
  if (!s.checkSpelling) return [];
  const known = new Set([
    ...COMMON_WORDS,
    ...s.customDictionary.map((w) => w.toLowerCase()),
    ...s.ignoreAllWords.map((w) => w.toLowerCase()),
  ]);
  const issues: SpellingIssue[] = [];
  for (const entry of reviewTexts(deck))
    for (const word of reviewWords(entry.text)) {
      const lower = word.toLowerCase();
      if (word.length < 3 || known.has(lower) || /^[A-Z]{2,}$/.test(word)) continue;
      issues.push({
        word,
        slideIndex: entry.slideIndex,
        shapeId: entry.shapeId,
        source: entry.source,
        suggestions: spellingSuggestions(word),
      });
    }
  return issues.slice(0, 500);
}

export function mapDeckText(deck: SlideDeck, fn: (text: string) => string): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => ({
      ...slide,
      notes: fn(slide.notes),
      shapes: slide.shapes.map((shape) => ({
        ...shape,
        text: fn(shape.text),
        table: shape.table
          ? { ...shape.table, rows: shape.table.rows.map((row) => row.map(fn)) }
          : shape.table,
      })),
    })),
  };
}

export function replaceWord(text: string, from: string, to: string, all: boolean): string {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, all ? 'giu' : 'iu');
  return text.replace(re, to);
}

/** Change one occurrence (first) or every occurrence deck-wide. */
export function changeSpelling(deck: SlideDeck, from: string, to: string, all: boolean): SlideDeck {
  if (!from.trim() || !to.trim()) return deck;
  if (all) return mapDeckText(deck, (t) => replaceWord(t, from, to, true));
  let done = false;
  return mapDeckText(deck, (t) => {
    if (done) return t;
    const next = replaceWord(t, from, to, false);
    if (next !== t) done = true;
    return next;
  });
}

export function ignoreWord(deck: SlideDeck, word: string, all: boolean): SlideDeck {
  if (!all) return deck; // ignore-once is UI session state
  const s = normalizeReviewSettings(deck.reviewSettings);
  const w = word.toLowerCase();
  if (s.ignoreAllWords.includes(w)) return deck;
  return {
    ...deck,
    reviewSettings: { ...s, ignoreAllWords: [...s.ignoreAllWords, w].slice(0, 2_000) },
  };
}

export function addToDictionary(deck: SlideDeck, word: string): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  const w = word.toLowerCase().trim();
  if (!w || s.customDictionary.includes(w)) return deck;
  return {
    ...deck,
    reviewSettings: { ...s, customDictionary: [...s.customDictionary, w].slice(0, 2_000) },
  };
}

export function addAutoCorrect(deck: SlideDeck, from: string, to: string): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  if (!from.trim() || !to.trim()) return deck;
  const rest = s.autoCorrect.filter((e) => e.from.toLowerCase() !== from.toLowerCase());
  return { ...deck, reviewSettings: { ...s, autoCorrect: [...rest, { from, to }].slice(0, 500) } };
}

export function applyAutoCorrect(deck: SlideDeck): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  let next = deck;
  for (const entry of s.autoCorrect) next = changeSpelling(next, entry.from, entry.to, true);
  return next;
}

/* ---------------- thesaurus / smart lookup ---------------- */

export const THESAURUS: Record<
  string,
  { synonyms: string[]; antonyms: string[]; definition: string }
> = {
  good: {
    synonyms: ['great', 'excellent', 'strong', 'positive'],
    antonyms: ['bad', 'poor'],
    definition: 'Of high quality or standard.',
  },
  great: {
    synonyms: ['excellent', 'outstanding', 'superb'],
    antonyms: ['poor', 'awful'],
    definition: 'Very large or excellent.',
  },
  big: {
    synonyms: ['large', 'huge', 'major'],
    antonyms: ['small', 'minor'],
    definition: 'Of considerable size or importance.',
  },
  important: {
    synonyms: ['key', 'critical', 'essential', 'vital'],
    antonyms: ['trivial', 'minor'],
    definition: 'Of great significance or value.',
  },
  increase: {
    synonyms: ['grow', 'rise', 'boost', 'expand'],
    antonyms: ['decrease', 'reduce'],
    definition: 'Become or make greater in size or amount.',
  },
  decrease: {
    synonyms: ['reduce', 'decline', 'drop', 'lower'],
    antonyms: ['increase', 'grow'],
    definition: 'Become or make smaller in size or amount.',
  },
  show: {
    synonyms: ['present', 'display', 'demonstrate', 'reveal'],
    antonyms: ['hide', 'conceal'],
    definition: 'Allow something to be seen.',
  },
  make: {
    synonyms: ['create', 'build', 'produce', 'form'],
    antonyms: ['destroy', 'break'],
    definition: 'Form something by putting parts together.',
  },
  new: {
    synonyms: ['fresh', 'novel', 'recent'],
    antonyms: ['old', 'stale'],
    definition: 'Recently created or discovered.',
  },
  fast: {
    synonyms: ['quick', 'rapid', 'swift'],
    antonyms: ['slow'],
    definition: 'Moving or able to move quickly.',
  },
  help: {
    synonyms: ['assist', 'support', 'aid'],
    antonyms: ['hinder', 'block'],
    definition: 'Make it easier for someone to do something.',
  },
  use: {
    synonyms: ['apply', 'employ', 'utilise'],
    antonyms: ['ignore', 'waste'],
    definition: 'Take or deploy something for a purpose.',
  },
};

export function thesaurusLookup(word: string) {
  const entry = THESAURUS[word.toLowerCase().trim()];
  return {
    word: word.trim(),
    synonyms: entry?.synonyms ?? [],
    antonyms: entry?.antonyms ?? [],
    definition: entry?.definition ?? '',
    webSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(`define ${word.trim()}`)}`,
  };
}

/* ---------------- statistics ---------------- */

export function reviewStatistics(deck: SlideDeck) {
  const texts = reviewTexts(deck);
  const shapeTexts = texts.filter((t) => t.source === 'shape');
  const notesTexts = texts.filter((t) => t.source === 'notes');
  const count = (entries: ReviewText[]) => ({
    words: entries.reduce((n, e) => n + reviewWords(e.text).length, 0),
    characters: entries.reduce((n, e) => n + e.text.replace(/\s/g, '').length, 0),
    charactersWithSpaces: entries.reduce((n, e) => n + e.text.length, 0),
    paragraphs: entries.reduce((n, e) => n + e.text.split(/\n+/).filter((p) => p.trim()).length, 0),
  });
  const all = count(texts);
  return {
    ...all,
    slides: deck.slides.length,
    hiddenSlides: deck.slides.filter((s) => s.hidden).length,
    notesWords: count(notesTexts).words,
    shapeWords: count(shapeTexts).words,
    comments: commentCounts(deck),
    shapes: deck.slides.reduce((n, s) => n + s.shapes.length, 0),
  };
}

/* ---------------- accessibility ---------------- */

export interface AccessibilityIssue {
  level: 'error' | 'warning' | 'tip';
  kind: string;
  slideIndex: number;
  shapeId: string;
  message: string;
  fix: string;
}

export function luminance(hex: string): number | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map(
    (i) => parseInt((m[1] ?? '').slice(i, i + 2), 16) / 255,
  );
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(fg: string, bg: string): number | null {
  const a = luminance(fg);
  const b = luminance(bg);
  if (a === null || b === null) return null;
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

export const ALT_KINDS = new Set(['image', 'video', 'chart', 'table', 'smartart', 'cameo', 'icon']);

export function accessibilityCheck(deck: SlideDeck): AccessibilityIssue[] {
  const issues: AccessibilityIssue[] = [];
  deck.slides.forEach((slide, slideIndex) => {
    const title = slide.shapes.find((s) => s.role === 'title' && s.text.trim());
    if (!title)
      issues.push({
        level: 'error',
        kind: 'missing-title',
        slideIndex,
        shapeId: '',
        message: 'Slide has no title',
        fix: 'Add a title placeholder with text',
      });
    const firstText = slide.shapes.find((s) => s.text.trim());
    if (title && firstText && firstText.id !== title.id)
      issues.push({
        level: 'warning',
        kind: 'reading-order',
        slideIndex,
        shapeId: title.id,
        message: 'Title is not first in reading order',
        fix: 'Move the title shape to the front',
      });
    for (const shape of slide.shapes) {
      if (ALT_KINDS.has(shape.kind) && !shape.altText.trim())
        issues.push({
          level: 'error',
          kind: 'missing-alt-text',
          slideIndex,
          shapeId: shape.id,
          message: `${shape.kind} has no alt text`,
          fix: 'Add alt text describing the content',
        });
      if (
        (shape.kind === 'video' || shape.kind === 'audio') &&
        slide.recording.captions.length === 0
      )
        issues.push({
          level: 'warning',
          kind: 'missing-captions',
          slideIndex,
          shapeId: shape.id,
          message: 'Media has no captions',
          fix: 'Add captions in Record or media settings',
        });
      if (shape.text.trim() && shape.fontSize < 12)
        issues.push({
          level: 'tip',
          kind: 'tiny-text',
          slideIndex,
          shapeId: shape.id,
          message: `Text is ${shape.fontSize}pt`,
          fix: 'Use at least 12pt text',
        });
      if (shape.text.trim()) {
        const ratio = contrastRatio(shape.color, slide.background);
        if (ratio !== null && ratio < 4.5)
          issues.push({
            level: 'warning',
            kind: 'low-contrast',
            slideIndex,
            shapeId: shape.id,
            message: `Contrast ${ratio.toFixed(1)}:1 is below 4.5:1`,
            fix: 'Darken text or lighten the background',
          });
      }
    }
  });
  return issues.slice(0, 1_000);
}

export function setAltText(
  deck: SlideDeck,
  slideIndex: number,
  shapeId: string,
  altText: string,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === slideIndex
        ? {
            ...slide,
            shapes: slide.shapes.map((s) =>
              s.id === shapeId ? { ...s, altText: altText.slice(0, 1_000) } : s,
            ),
          }
        : slide,
    ),
  };
}

/** Reading-order fix: title first, then shapes top-to-bottom. */
export function fixReadingOrder(deck: SlideDeck, slideIndex: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === slideIndex
        ? {
            ...slide,
            shapes: [...slide.shapes].sort((a, b) =>
              a.role === 'title' ? -1 : b.role === 'title' ? 1 : a.y - b.y || a.x - b.x,
            ),
          }
        : slide,
    ),
  };
}

/* ---------------- translate / language ---------------- */

export const GLOSSARY: Record<string, Record<string, string>> = {
  hello: { cs: 'ahoj', sk: 'ahoj', de: 'hallo', fr: 'bonjour', es: 'hola' },
  welcome: { cs: 'vítejte', sk: 'vitajte', de: 'willkommen', fr: 'bienvenue', es: 'bienvenidos' },
  thank: { cs: 'děkuji', sk: 'ďakujem', de: 'danke', fr: 'merci', es: 'gracias' },
  thanks: { cs: 'děkuji', sk: 'ďakujem', de: 'danke', fr: 'merci', es: 'gracias' },
  presentation: {
    cs: 'prezentace',
    sk: 'prezentácia',
    de: 'präsentation',
    fr: 'présentation',
    es: 'presentación',
  },
  slide: { cs: 'snímek', sk: 'snímka', de: 'folie', fr: 'diapositive', es: 'diapositiva' },
  slides: { cs: 'snímky', sk: 'snímky', de: 'folien', fr: 'diapositives', es: 'diapositivas' },
  title: { cs: 'nadpis', sk: 'nadpis', de: 'titel', fr: 'titre', es: 'título' },
  summary: { cs: 'shrnutí', sk: 'zhrnutie', de: 'zusammenfassung', fr: 'résumé', es: 'resumen' },
  introduction: {
    cs: 'úvod',
    sk: 'úvod',
    de: 'einführung',
    fr: 'introduction',
    es: 'introducción',
  },
  overview: { cs: 'přehled', sk: 'prehľad', de: 'überblick', fr: 'aperçu', es: 'resumen' },
  results: { cs: 'výsledky', sk: 'výsledky', de: 'ergebnisse', fr: 'résultats', es: 'resultados' },
  growth: { cs: 'růst', sk: 'rast', de: 'wachstum', fr: 'croissance', es: 'crecimiento' },
  team: { cs: 'tým', sk: 'tím', de: 'team', fr: 'équipe', es: 'equipo' },
  project: { cs: 'projekt', sk: 'projekt', de: 'projekt', fr: 'projet', es: 'proyecto' },
  business: { cs: 'obchod', sk: 'obchod', de: 'geschäft', fr: 'affaires', es: 'negocios' },
  market: { cs: 'trh', sk: 'trh', de: 'markt', fr: 'marché', es: 'mercado' },
  product: { cs: 'produkt', sk: 'produkt', de: 'produkt', fr: 'produit', es: 'producto' },
  questions: { cs: 'otázky', sk: 'otázky', de: 'fragen', fr: 'questions', es: 'preguntas' },
  contact: { cs: 'kontakt', sk: 'kontakt', de: 'kontakt', fr: 'contact', es: 'contacto' },
  new: { cs: 'nový', sk: 'nový', de: 'neu', fr: 'nouveau', es: 'nuevo' },
  good: { cs: 'dobrý', sk: 'dobrý', de: 'gut', fr: 'bon', es: 'bueno' },
  great: { cs: 'skvělý', sk: 'skvelý', de: 'großartig', fr: 'excellent', es: 'excelente' },
  important: { cs: 'důležitý', sk: 'dôležitý', de: 'wichtig', fr: 'important', es: 'importante' },
  data: { cs: 'data', sk: 'dáta', de: 'daten', fr: 'données', es: 'datos' },
  plan: { cs: 'plán', sk: 'plán', de: 'plan', fr: 'plan', es: 'plan' },
  future: { cs: 'budoucnost', sk: 'budúcnosť', de: 'zukunft', fr: 'avenir', es: 'futuro' },
};

export function translateText(text: string, from: string, to: string): string {
  if (from === to) return text;
  return text.replace(/[\p{L}][\p{L}'’-]*/gu, (word) => {
    const entry = GLOSSARY[word.toLowerCase()];
    if (!entry) return word;
    if (to === 'en') return word;
    const translated = entry[to];
    if (!translated) return word;
    return /^[A-Z]/.test(word)
      ? (translated[0] ?? '').toUpperCase() + translated.slice(1)
      : translated;
  });
}

export function translateDeck(deck: SlideDeck, from: string, to: string): SlideDeck {
  return mapDeckText(deck, (t) => translateText(t, from, to));
}

export const STOPWORDS: Record<string, string[]> = {
  en: ['the', 'and', 'is', 'of', 'to', 'in', 'for', 'with'],
  cs: ['a', 'je', 'se', 'na', 'pro', 's', 'v', 'že'],
  sk: ['a', 'je', 'sa', 'na', 'pre', 's', 'v', 'že'],
  de: ['der', 'die', 'und', 'ist', 'in', 'für', 'mit', 'das'],
  fr: ['le', 'la', 'et', 'est', 'dans', 'pour', 'avec', 'les'],
  es: ['el', 'la', 'y', 'es', 'en', 'para', 'con', 'los'],
};

export function detectLanguage(text: string): string {
  const words = reviewWords(text.toLowerCase());
  let best = 'en';
  let bestScore = -1;
  for (const [lang, stops] of Object.entries(STOPWORDS)) {
    const score = words.filter((w) => stops.includes(w)).length;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}

/* ---------------- comments navigation ---------------- */

export interface CommentRef {
  slideIndex: number;
  commentId: string;
  author: string;
  body: string;
  resolved: boolean;
}

export function commentRefs(deck: SlideDeck): CommentRef[] {
  return deck.slides.flatMap((slide, slideIndex) =>
    slide.comments.map((c) => ({
      slideIndex,
      commentId: c.id,
      author: c.author,
      body: c.body,
      resolved: c.resolved,
    })),
  );
}

export function nextComment(
  deck: SlideDeck,
  fromSlide: number,
  direction: 1 | -1,
): CommentRef | null {
  const refs = commentRefs(deck);
  if (refs.length === 0) return null;
  const ordered = direction === 1 ? refs : [...refs].reverse();
  return (ordered.find((r) =>
    direction === 1 ? r.slideIndex > fromSlide : r.slideIndex < fromSlide,
  ) ?? ordered[0])!;
}

export function newReviewComment(
  deck: SlideDeck,
  slideIndex: number,
  author: string,
  body: string,
  shapeId = '',
): SlideDeck {
  const i = Math.min(Math.max(0, slideIndex), deck.slides.length - 1);
  return {
    ...deck,
    slides: deck.slides.map((slide, idx) =>
      idx === i
        ? addComment(slide, {
            author: author || 'Reviewer',
            body,
            anchor: shapeId ? 'shape' : 'slide',
            shapeId,
          })
        : slide,
    ),
  };
}

export function deleteReviewComment(
  deck: SlideDeck,
  slideIndex: number,
  commentId: string,
): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === slideIndex ? deleteComment(slide, commentId) : slide,
    ),
  };
}

/* ---------------- compare / revisions ---------------- */
