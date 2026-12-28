import { describe, expect, test } from 'bun:test';
import cs from '../../src/i18n/cs';
import en from '../../src/i18n/en';
import sk from '../../src/i18n/sk';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../src/lib/i18n-parity/flatten-translations';

// UX §4 (TODO row 39): destructive labels name their object
// ("Delete file", not "Delete") in every shipped locale.
const NAMED: Record<string, string> = {
  'cadCollab.delete': 'Delete comment',
  'cadCollab.revoke': 'Revoke access',
  'hosts.delete': 'Delete host',
  'music.delete': 'Delete playlist',
  'remote.remove': 'Remove mapping',
  'repository.code.delete': 'Delete file',
  'repository.projectsPage.delete': 'Delete project',
  'sheet.styles.delete': 'Delete style',
  'slide.delete': 'Delete comment',
  'windowManager.rules.delete': 'Delete rule',
};

describe('destructive labels name their object (UX §4)', () => {
  test('EN labels resolve to verb + object', () => {
    const flat = flattenTranslations(en as TranslationTree);
    for (const [key, label] of Object.entries(NAMED)) {
      expect(flat[key]).toBe(label);
    }
  });

  test('CS and SK labels also carry verb + object', () => {
    for (const locale of [cs, sk]) {
      const flat = flattenTranslations(locale as TranslationTree);
      for (const key of Object.keys(NAMED)) {
        expect(flat[key]?.trim().split(/\s+/).length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
