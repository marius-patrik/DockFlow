/** Part 2 of 2 — split from ../slide-review.ts; entry re-exports all parts. */
import { commentCounts } from '../slide-comments-text';
import type { SlideDeck, SlideReviewRevision } from '../slide-model';
import {
  accessibilityCheck,
  checkSpelling,
  detectLanguage,
  normalizeReviewSettings,
  reviewStatistics,
  reviewTexts,
  reviewWords,
} from './part-01';

export function compareDecks(
  deck: SlideDeck,
  other: SlideDeck,
  author = '',
): SlideReviewRevision[] {
  const revisions: SlideReviewRevision[] = [];
  const max = Math.max(deck.slides.length, other.slides.length);
  for (let i = 0; i < max; i++) {
    const a = deck.slides[i];
    const b = other.slides[i];
    if (!a && b) {
      revisions.push({
        id: `rev-${i}-slide`,
        kind: 'slide',
        slideId: b.id,
        slideIndex: i,
        shapeId: '',
        before: '',
        after: `Slide added (${b.shapes.length} shapes)`,
        author,
        status: 'pending',
      });
      continue;
    }
    if (a && !b) {
      revisions.push({
        id: `rev-${i}-slide`,
        kind: 'slide',
        slideId: a.id,
        slideIndex: i,
        shapeId: '',
        before: `Slide removed (${a.shapes.length} shapes)`,
        after: '',
        author,
        status: 'pending',
      });
      continue;
    }
    if (!a || !b) continue;
    if (a.background !== b.background || a.layout !== b.layout)
      revisions.push({
        id: `rev-${i}-format`,
        kind: 'formatting',
        slideId: a.id,
        slideIndex: i,
        shapeId: '',
        before: `${a.layout} ${a.background}`,
        after: `${b.layout} ${b.background}`,
        author,
        status: 'pending',
      });
    const byId = new Map(b.shapes.map((s) => [s.id, s]));
    for (const shape of a.shapes) {
      const otherShape = byId.get(shape.id);
      if (!otherShape) {
        if (shape.text.trim())
          revisions.push({
            id: `rev-${i}-${shape.id}`,
            kind: 'deletion',
            slideId: a.id,
            slideIndex: i,
            shapeId: shape.id,
            before: shape.text.slice(0, 4_000),
            after: '',
            author,
            status: 'pending',
          });
      } else if (otherShape.text !== shape.text) {
        revisions.push({
          id: `rev-${i}-${shape.id}`,
          kind: otherShape.text ? 'insertion' : 'deletion',
          slideId: a.id,
          slideIndex: i,
          shapeId: shape.id,
          before: shape.text.slice(0, 4_000),
          after: otherShape.text.slice(0, 4_000),
          author,
          status: 'pending',
        });
      } else if (otherShape.color !== shape.color || otherShape.fontSize !== shape.fontSize) {
        revisions.push({
          id: `rev-${i}-${shape.id}`,
          kind: 'formatting',
          slideId: a.id,
          slideIndex: i,
          shapeId: shape.id,
          before: `${shape.color} ${shape.fontSize}pt`,
          after: `${otherShape.color} ${otherShape.fontSize}pt`,
          author,
          status: 'pending',
        });
      }
    }
    for (const shape of b.shapes)
      if (!a.shapes.some((s) => s.id === shape.id) && shape.text.trim())
        revisions.push({
          id: `rev-${i}-${shape.id}`,
          kind: 'insertion',
          slideId: a.id,
          slideIndex: i,
          shapeId: shape.id,
          before: '',
          after: shape.text.slice(0, 4_000),
          author,
          status: 'pending',
        });
  }
  return revisions.slice(0, 2_000);
}

export function startCompare(deck: SlideDeck, other: SlideDeck, author = ''): SlideDeck {
  const s = normalizeReviewSettings(deck.reviewSettings);
  return {
    ...deck,
    reviewSettings: { ...s, compareTracking: true },
    reviewRevisions: compareDecks(deck, other, author),
  };
}

export function applyRevision(deck: SlideDeck, revision: SlideReviewRevision): SlideDeck {
  if (!revision.shapeId || revision.kind === 'formatting' || revision.kind === 'slide') return deck;
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      i === revision.slideIndex
        ? {
            ...slide,
            shapes: slide.shapes.map((s) =>
              s.id === revision.shapeId ? { ...s, text: revision.after } : s,
            ),
          }
        : slide,
    ),
  };
}

export function resolveRevision(deck: SlideDeck, revisionId: string, accept: boolean): SlideDeck {
  const revision = deck.reviewRevisions.find((r) => r.id === revisionId);
  if (!revision || revision.status !== 'pending') return deck;
  const next = accept ? applyRevision(deck, revision) : deck;
  return {
    ...next,
    reviewRevisions: next.reviewRevisions.map((r) =>
      r.id === revisionId ? { ...r, status: accept ? 'accepted' : 'rejected' } : r,
    ),
  };
}

export function resolveAllRevisions(deck: SlideDeck, accept: boolean): SlideDeck {
  let next = deck;
  for (const r of deck.reviewRevisions.filter((x) => x.status === 'pending'))
    next = resolveRevision(next, r.id, accept);
  return next;
}

/** End Review: accept everything pending, stop tracking. */
export function endReview(deck: SlideDeck): SlideDeck {
  const accepted = resolveAllRevisions(deck, true);
  const s = normalizeReviewSettings(accepted.reviewSettings);
  return { ...accepted, reviewSettings: { ...s, compareTracking: false } };
}

/* ---------------- ink / restrict ---------------- */

export function deleteReviewInk(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? {
            ...slide,
            shapes: slide.shapes.filter((s) => s.kind !== 'ink'),
            recording: { ...slide.recording, strokes: [] },
          }
        : slide,
    ),
  };
}

export function canEditReview(deck: SlideDeck, author: string): boolean {
  const s = normalizeReviewSettings(deck.reviewSettings);
  if (!s.restrictEditing) return true;
  return !s.blockedAuthors.some((a) => a.toLowerCase() === author.trim().toLowerCase());
}

/* ---------------- proofing / editor ---------------- */

export interface EditorIssue {
  kind: 'spelling' | 'grammar' | 'clarity' | 'conciseness' | 'formality';
  slideIndex: number;
  message: string;
  excerpt: string;
}

export const FILLER = [
  'in order to',
  'due to the fact that',
  'a lot of',
  'very',
  'really',
  'just',
  'actually',
  'basically',
];
export const INFORMAL = [
  "don't",
  "can't",
  "won't",
  "it's",
  'gonna',
  'wanna',
  'yeah',
  'stuff',
  'things',
];

export function editorCheck(deck: SlideDeck): {
  issues: EditorIssue[];
  scores: Record<string, number>;
} {
  const s = normalizeReviewSettings(deck.reviewSettings);
  const issues: EditorIssue[] = [];
  for (const issue of checkSpelling(deck))
    issues.push({
      kind: 'spelling',
      slideIndex: issue.slideIndex,
      message: `Possible spelling: ${issue.word}`,
      excerpt: issue.word,
    });
  for (const entry of reviewTexts(deck)) {
    const text = entry.text;
    if (s.checkGrammar) {
      if (/ {2,}/.test(text))
        issues.push({
          kind: 'grammar',
          slideIndex: entry.slideIndex,
          message: 'Double space',
          excerpt: text.slice(0, 80),
        });
      if (/\s[,.!?;:]/.test(text))
        issues.push({
          kind: 'grammar',
          slideIndex: entry.slideIndex,
          message: 'Space before punctuation',
          excerpt: text.slice(0, 80),
        });
      if (s.checkRepeatedWords) {
        const repeated = /\b(\p{L}+)\s+\1\b/iu.exec(text);
        if (repeated)
          issues.push({
            kind: 'grammar',
            slideIndex: entry.slideIndex,
            message: `Repeated word: ${repeated[1]}`,
            excerpt: repeated[0],
          });
      }
      const lowerStart = /(?:^|[.!?]\s+)([a-z])/.exec(text);
      if (lowerStart)
        issues.push({
          kind: 'grammar',
          slideIndex: entry.slideIndex,
          message: 'Sentence starts lowercase',
          excerpt: text.slice(0, 80),
        });
    }
    if (s.editorClarity)
      for (const sentence of text.split(/[.!?]+/))
        if (reviewWords(sentence).length > 25)
          issues.push({
            kind: 'clarity',
            slideIndex: entry.slideIndex,
            message: 'Long sentence (over 25 words)',
            excerpt: sentence.trim().slice(0, 80),
          });
    if (s.editorConciseness)
      for (const filler of FILLER)
        if (text.toLowerCase().includes(filler))
          issues.push({
            kind: 'conciseness',
            slideIndex: entry.slideIndex,
            message: `Filler phrase: ${filler}`,
            excerpt: filler,
          });
    if (s.editorFormality)
      for (const word of INFORMAL)
        if (text.toLowerCase().includes(word))
          issues.push({
            kind: 'formality',
            slideIndex: entry.slideIndex,
            message: `Informal wording: ${word}`,
            excerpt: word,
          });
  }
  const kinds = ['spelling', 'grammar', 'clarity', 'conciseness', 'formality'] as const;
  const scores: Record<string, number> = {};
  for (const kind of kinds)
    scores[kind] = Math.max(0, 100 - issues.filter((i) => i.kind === kind).length * 10);
  scores.overall = Math.round(kinds.reduce((n, k) => n + (scores[k] ?? 0), 0) / kinds.length);
  return { issues: issues.slice(0, 500), scores };
}

/* ---------------- compatibility / inspect ---------------- */

export function compatibilityCheck(deck: SlideDeck): string[] {
  const warnings: string[] = [];
  const kinds = new Set(deck.slides.flatMap((s) => s.shapes.map((sh) => sh.kind)));
  if (kinds.has('smartart'))
    warnings.push('SmartArt exports as grouped shapes in older PowerPoint');
  if (kinds.has('cameo')) warnings.push('Cameo camera placeholders need PowerPoint 365');
  if (kinds.has('video') || kinds.has('audio'))
    warnings.push('Embedded media increases file size and may not play in older versions');
  if (deck.slides.some((s) => s.recording.narrationDataUrl))
    warnings.push('Recorded narration is embedded per slide');
  if (deck.reviewRevisions.some((r) => r.status === 'pending'))
    warnings.push('Pending compare revisions are not in PPTX export');
  return warnings;
}

export function inspectDocument(deck: SlideDeck) {
  return {
    comments: commentCounts(deck).total,
    notesSlides: deck.slides.filter((s) => s.notes.trim()).length,
    hiddenSlides: deck.slides.filter((s) => s.hidden).length,
    personalProperties: [
      deck.properties.author,
      deck.properties.company,
      deck.properties.keywords,
    ].filter(Boolean).length,
    pendingRevisions: deck.reviewRevisions.filter((r) => r.status === 'pending').length,
  };
}

/** Inspector clean: remove comments, notes, hidden slides, properties. */
export function cleanDocument(deck: SlideDeck): SlideDeck {
  const visible = deck.slides.filter((s) => !s.hidden);
  return {
    ...deck,
    properties: {
      author: '',
      subject: '',
      keywords: '',
      comments: '',
      category: '',
      status: '',
      company: '',
    },
    reviewRevisions: [],
    slides: (visible.length ? visible : deck.slides).map((slide) => ({
      ...slide,
      hidden: false,
      notes: '',
      comments: [],
    })),
  };
}

export function reviewSummary(deck: SlideDeck) {
  const s = normalizeReviewSettings(deck.reviewSettings);
  const accessibility = accessibilityCheck(deck);
  return {
    statistics: reviewStatistics(deck),
    spellingIssues: checkSpelling(deck).length,
    accessibility: {
      errors: accessibility.filter((i) => i.level === 'error').length,
      warnings: accessibility.filter((i) => i.level === 'warning').length,
      tips: accessibility.filter((i) => i.level === 'tip').length,
    },
    comments: commentCounts(deck),
    pendingRevisions: deck.reviewRevisions.filter((r) => r.status === 'pending').length,
    proofingLanguage: s.proofingLanguage,
    detectedLanguage: s.detectLanguage
      ? detectLanguage(
          reviewTexts(deck)
            .map((t) => t.text)
            .join(' '),
        )
      : s.proofingLanguage,
    editorScores: editorCheck(deck).scores,
    compatibilityWarnings: compatibilityCheck(deck),
    inspect: inspectDocument(deck),
  };
}
