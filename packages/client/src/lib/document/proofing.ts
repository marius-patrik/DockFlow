/**
 * Editor proofing engine (Word Editor parity): deterministic,
 * explainable rules over paragraph texts, grouped into Word's Editor
 * categories with a 0–100 score. Pure — run server-side via
 * `document.proofing.analyze`, rendered by the Editor pane.
 */

export type ProofingCategory =
  'spelling' | 'grammar' | 'clarity' | 'conciseness' | 'formality' | 'vocabulary' | 'punctuation';

export interface ProofingIssue {
  id: string;
  category: ProofingCategory;
  rule: string;
  paragraph: number;
  start: number;
  end: number;
  excerpt: string;
  message: string;
  /** Replacement for [start,end) when a mechanical fix exists. */
  fix?: string;
}

export interface ProofingCategorySummary {
  category: ProofingCategory;
  count: number;
}

export interface ProofingResult {
  score: number;
  wordCount: number;
  categories: ProofingCategorySummary[];
  issues: ProofingIssue[];
}

export const PROOFING_CATEGORIES: ProofingCategory[] = [
  'spelling',
  'grammar',
  'clarity',
  'conciseness',
  'formality',
  'vocabulary',
  'punctuation',
];

/** Common misspellings with an unambiguous correction. */
const MISSPELLINGS: Record<string, string> = {
  teh: 'the',
  recieve: 'receive',
  adress: 'address',
  occured: 'occurred',
  seperate: 'separate',
  definately: 'definitely',
  goverment: 'government',
  enviroment: 'environment',
  accomodate: 'accommodate',
  existance: 'existence',
  independant: 'independent',
  neccessary: 'necessary',
  occassion: 'occasion',
  posession: 'possession',
  publically: 'publicly',
  refering: 'referring',
  rember: 'remember',
  rythm: 'rhythm',
  succesful: 'successful',
  tendancy: 'tendency',
  tommorow: 'tomorrow',
  truely: 'truly',
  untill: 'until',
  wich: 'which',
  writen: 'written',
  langauge: 'language',
  libary: 'library',
  maintanance: 'maintenance',
  noticable: 'noticeable',
  preceed: 'precede',
  pronounciation: 'pronunciation',
  questionaire: 'questionnaire',
};

/** Filler phrases with a shorter equivalent (conciseness). */
const FILLER: Array<[RegExp, string]> = [
  [/\bin order to\b/gi, 'to'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bin spite of the fact that\b/gi, 'although'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bin the event that\b/gi, 'if'],
  [/\bfor the purpose of\b/gi, 'for'],
  [/\bwith regard to\b/gi, 'about'],
  [/\bin the near future\b/gi, 'soon'],
  [/\ba large number of\b/gi, 'many'],
  [/\bhas the ability to\b/gi, 'can'],
  [/\bis able to\b/gi, 'can'],
  [/\bmake use of\b/gi, 'use'],
];

const INFORMAL: Record<string, string> = {
  gonna: 'going to',
  wanna: 'want to',
  gotta: 'have to',
  kinda: 'somewhat',
  sorta: 'somewhat',
  yeah: 'yes',
  nope: 'no',
  stuff: 'material',
  things: 'items',
  lots: 'many',
  get: 'obtain',
  buy: 'purchase',
};

const CONTRACTIONS: Record<string, string> = {
  "don't": 'do not',
  "doesn't": 'does not',
  "can't": 'cannot',
  "won't": 'will not',
  "isn't": 'is not',
  "aren't": 'are not',
  "didn't": 'did not',
  "couldn't": 'could not',
  "shouldn't": 'should not',
  "wouldn't": 'would not',
  "it's": 'it is',
  "that's": 'that is',
  "there's": 'there is',
  "we're": 'we are',
  "you're": 'you are',
};

function matchCase(source: string, replacement: string): string {
  if (source[0] === source[0]?.toLocaleUpperCase())
    return replacement[0]!.toLocaleUpperCase() + replacement.slice(1);
  return replacement;
}

export function analyzeProofing(
  paragraphs: string[],
  options: { longSentenceWords?: number | undefined } = {},
): ProofingResult {
  const issues: ProofingIssue[] = [];
  const longSentence = options.longSentenceWords ?? 30;
  let wordCount = 0;
  const wordUse = new Map<
    string,
    { count: number; paragraph: number; start: number; end: number }
  >();

  const add = (issue: Omit<ProofingIssue, 'id' | 'excerpt'>, text: string) => {
    issues.push({
      ...issue,
      id: `${issue.rule}:${issue.paragraph}:${issue.start}`,
      excerpt: text.slice(Math.max(0, issue.start - 20), issue.end + 20),
    });
  };

  paragraphs.forEach((text, paragraph) => {
    const words = [...text.matchAll(/[\p{L}][\p{L}'’-]*/gu)];
    wordCount += words.length;

    for (const match of words) {
      const word = match[0];
      const lower = word.toLocaleLowerCase().replace(/’/g, "'");
      const start = match.index ?? 0;
      const end = start + word.length;
      if (MISSPELLINGS[lower]) {
        add(
          {
            category: 'spelling',
            rule: 'misspelling',
            paragraph,
            start,
            end,
            message: `“${word}” may be misspelled.`,
            fix: matchCase(word, MISSPELLINGS[lower]),
          },
          text,
        );
      }
      if (CONTRACTIONS[lower]) {
        add(
          {
            category: 'formality',
            rule: 'contraction',
            paragraph,
            start,
            end,
            message: `Consider the formal form of “${word}”.`,
            fix: matchCase(word, CONTRACTIONS[lower]),
          },
          text,
        );
      } else if (INFORMAL[lower] && lower !== 'get' && lower !== 'things') {
        add(
          {
            category: 'formality',
            rule: 'informal',
            paragraph,
            start,
            end,
            message: `“${word}” is informal.`,
            fix: matchCase(word, INFORMAL[lower]),
          },
          text,
        );
      }
      if (lower.length > 4) {
        const entry = wordUse.get(lower);
        if (entry) entry.count += 1;
        else wordUse.set(lower, { count: 1, paragraph, start, end });
      }
    }

    // Repeated word ("the the").
    for (const match of text.matchAll(/\b([\p{L}]+)(\s+)\1\b/giu)) {
      const start = match.index ?? 0;
      add(
        {
          category: 'grammar',
          rule: 'repeated-word',
          paragraph,
          start,
          end: start + match[0].length,
          message: `“${match[1]}” is repeated.`,
          fix: match[1] ?? '',
        },
        text,
      );
    }
    // Sentence capitalisation.
    for (const match of text.matchAll(/(^|[.!?]\s+)([\p{Ll}])/gu)) {
      const start = (match.index ?? 0) + match[1]!.length;
      add(
        {
          category: 'grammar',
          rule: 'sentence-capital',
          paragraph,
          start,
          end: start + 1,
          message: 'Sentences start with a capital letter.',
          fix: match[2]!.toLocaleUpperCase(),
        },
        text,
      );
    }
    // Space before punctuation / double spaces / double punctuation.
    for (const match of text.matchAll(/\s+([,.;:!?])/g)) {
      const start = match.index ?? 0;
      add(
        {
          category: 'punctuation',
          rule: 'space-before-punctuation',
          paragraph,
          start,
          end: start + match[0].length,
          message: 'No space before punctuation.',
          fix: match[1] ?? '',
        },
        text,
      );
    }
    for (const match of text.matchAll(/ {2,}/g)) {
      const start = match.index ?? 0;
      add(
        {
          category: 'punctuation',
          rule: 'double-space',
          paragraph,
          start,
          end: start + match[0].length,
          message: 'Use a single space.',
          fix: ' ',
        },
        text,
      );
    }
    for (const match of text.matchAll(/([.!?])\1+/g)) {
      const start = match.index ?? 0;
      add(
        {
          category: 'punctuation',
          rule: 'double-punctuation',
          paragraph,
          start,
          end: start + match[0].length,
          message: 'Repeated punctuation.',
          fix: match[1] ?? '',
        },
        text,
      );
    }
    // Unbalanced quotes / parentheses.
    const pairs: Array<[string, string, string]> = [
      ['(', ')', 'parentheses'],
      ['[', ']', 'brackets'],
      ['“', '”', 'quotes'],
      ['„', '“', 'quotes'],
    ];
    for (const [open, close, name] of pairs) {
      const opens = [...text].filter((c) => c === open).length;
      const closes = [...text].filter((c) => c === close).length;
      if (opens !== closes && text.trim()) {
        add(
          {
            category: 'punctuation',
            rule: 'unbalanced',
            paragraph,
            start: 0,
            end: text.length,
            message: `Unbalanced ${name} in this paragraph (${opens} opening, ${closes} closing).`,
          },
          text,
        );
      }
    }
    // Conciseness filler.
    for (const [pattern, replacement] of FILLER) {
      for (const match of text.matchAll(pattern)) {
        const start = match.index ?? 0;
        add(
          {
            category: 'conciseness',
            rule: 'filler',
            paragraph,
            start,
            end: start + match[0].length,
            message: `“${match[0]}” can be shorter.`,
            fix: matchCase(match[0], replacement),
          },
          text,
        );
      }
    }
    // Long sentences (clarity).
    let sentenceStart = 0;
    for (const match of text.matchAll(/[^.!?]+[.!?]+/g)) {
      const sentence = match[0];
      const count = sentence.trim().split(/\s+/).filter(Boolean).length;
      const start = match.index ?? sentenceStart;
      if (count > longSentence) {
        add(
          {
            category: 'clarity',
            rule: 'long-sentence',
            paragraph,
            start,
            end: start + sentence.length,
            message: `This sentence is ${count} words long; consider splitting it.`,
          },
          text,
        );
      }
      sentenceStart = start + sentence.length;
    }
    // Missing final punctuation on a prose paragraph.
    const trimmed = text.trim();
    if (trimmed.length > 40 && !/[.!?:;”"')\]]$/.test(trimmed)) {
      add(
        {
          category: 'punctuation',
          rule: 'missing-final-punctuation',
          paragraph,
          start: text.length,
          end: text.length,
          message: 'This paragraph ends without punctuation.',
          fix: '.',
        },
        text,
      );
    }
  });

  // Vocabulary: a content word used very often.
  for (const [word, entry] of wordUse) {
    if (entry.count >= 8 && wordCount > 0 && entry.count / wordCount > 0.02) {
      issues.push({
        id: `overused-word:${entry.paragraph}:${entry.start}`,
        category: 'vocabulary',
        rule: 'overused-word',
        paragraph: entry.paragraph,
        start: entry.start,
        end: entry.end,
        excerpt: word,
        message: `“${word}” appears ${entry.count} times; consider varying the vocabulary.`,
      });
    }
  }

  issues.sort((a, b) => a.paragraph - b.paragraph || a.start - b.start);
  const categories = PROOFING_CATEGORIES.map((category) => ({
    category,
    count: issues.filter((issue) => issue.category === category).length,
  }));
  const weighted = issues.reduce(
    (sum, issue) => sum + (issue.category === 'spelling' || issue.category === 'grammar' ? 2 : 1),
    0,
  );
  const score =
    wordCount === 0
      ? 100
      : Math.max(0, Math.min(100, Math.round(100 - (weighted / wordCount) * 100)));
  return { score, wordCount, categories, issues };
}
