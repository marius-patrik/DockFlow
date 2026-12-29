import { describe, expect, test } from 'bun:test';
import cs from '../../../packages/client/src/i18n/cs';
import en from '../../../packages/client/src/i18n/en';
import sk from '../../../packages/client/src/i18n/sk';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../../packages/client/src/lib/i18n-parity/flatten-translations';

// Every sheet.review.* key the review sidebar renders resolves to real
// copy in each shipped locale (TODO row 71 stack: keys were missing).
const REVIEW_KEYS = [
  'title',
  'statistics',
  'accessibility',
  'previous',
  'next',
  'noFindings',
  'cellRef',
  'author',
  'text',
  'newComment',
  'newNote',
  'convertNotes',
  'showComments',
  'showNotes',
  'showIndicators',
  'resolved',
  'reply',
  'resolve',
  'reopen',
  'deleteNote',
  'deleteComment',
  'hideNote',
  'showNote',
  'convertNote',
];

describe('sheet review i18n', () => {
  test('review strings resolve in EN, CS and SK', () => {
    for (const resource of [en, cs, sk]) {
      const flat = flattenTranslations(resource as TranslationTree);
      for (const key of REVIEW_KEYS) {
        expect(flat[`sheet.review.${key}`]?.trim().length).toBeGreaterThan(0);
      }
    }
  });
});
