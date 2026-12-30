export const REVIEW_LANGUAGES = ['en', 'cs', 'sk', 'de', 'fr', 'es'] as const;

export interface ReviewText {
  slideIndex: number;
  slideId: string;
  shapeId: string;
  source: 'shape' | 'notes';
  text: string;
}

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

export interface SpellingIssue {
  word: string;
  slideIndex: number;
  shapeId: string;
  source: 'shape' | 'notes';
  suggestions: string[];
}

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

export interface AccessibilityIssue {
  level: 'error' | 'warning' | 'tip';
  kind: string;
  slideIndex: number;
  shapeId: string;
  message: string;
  fix: string;
}

export const ALT_KINDS = new Set(['image', 'video', 'chart', 'table', 'smartart', 'cameo', 'icon']);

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

export const STOPWORDS: Record<string, string[]> = {
  en: ['the', 'and', 'is', 'of', 'to', 'in', 'for', 'with'],
  cs: ['a', 'je', 'se', 'na', 'pro', 's', 'v', 'že'],
  sk: ['a', 'je', 'sa', 'na', 'pre', 's', 'v', 'že'],
  de: ['der', 'die', 'und', 'ist', 'in', 'für', 'mit', 'das'],
  fr: ['le', 'la', 'et', 'est', 'dans', 'pour', 'avec', 'les'],
  es: ['el', 'la', 'y', 'es', 'en', 'para', 'con', 'los'],
};

export interface CommentRef {
  slideIndex: number;
  commentId: string;
  author: string;
  body: string;
  resolved: boolean;
}
