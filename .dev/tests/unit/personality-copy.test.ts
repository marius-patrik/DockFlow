import { describe, expect, test } from 'bun:test';
import cs from '../../../packages/client/src/i18n/cs';
import en from '../../../packages/client/src/i18n/en';
import sk from '../../../packages/client/src/i18n/sk';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../../packages/client/src/lib/i18n-parity/flatten-translations';
import { personalityDay } from '../../../packages/client/src/lib/microcopy/personality-day';
import {
  PERSONALITY_LINE_COUNT,
  personalityLineKey,
} from '../../../packages/client/src/lib/microcopy/personality-line-key';

// UX §4 (TODO row 39): personality in low-stakes copy — empty Agent
// chat and browser new-tab page rotate a warm line daily in every
// shipped locale; errors/security/private surfaces stay plain.
describe('personality copy (UX §4)', () => {
  test('the line is stable within a day and rotates across days', () => {
    expect(personalityLineKey('chat', 100)).toBe(personalityLineKey('chat', 100));
    const keys = [100, 101, 102].map((day) => personalityLineKey('chat', day));
    expect(new Set(keys).size).toBe(PERSONALITY_LINE_COUNT);
    expect(personalityLineKey('chat', 103)).toBe(personalityLineKey('chat', 100));
  });

  test('chat and new-tab surfaces show different slots on the same day', () => {
    for (const day of [0, 1, 2, 100, 20_000]) {
      expect(personalityLineKey('chat', day)).not.toBe(
        personalityLineKey('newTab', day).replace('newTab', 'chat'),
      );
    }
  });

  test('every locale carries a distinct line for every slot', () => {
    for (const locale of [en, cs, sk]) {
      const flat = flattenTranslations(locale as TranslationTree);
      for (const surface of ['chat', 'newTab']) {
        const lines = Array.from(
          { length: PERSONALITY_LINE_COUNT },
          (_, index) => flat[`personality.${surface}${index}`],
        );
        expect(lines.map((line) => line?.trim().length)).toEqual(
          surface === 'chat' && locale === en
            ? [41, 49, 29]
            : surface === 'newTab' && locale === en
              ? [32, 51, 44]
              : surface === 'chat' && locale === cs
                ? [35, 49, 27]
                : surface === 'newTab' && locale === cs
                  ? [31, 53, 37]
                  : surface === 'chat'
                    ? [34, 50, 28]
                    : [32, 55, 37],
        );
        expect(new Set(lines).size).toBe(PERSONALITY_LINE_COUNT);
      }
    }
  });

  test('the rotation seed advances by one per local day', () => {
    const morning = new Date(2026, 11, 28, 9, 0);
    const nextMorning = new Date(2026, 11, 29, 9, 0);
    expect(personalityDay(nextMorning) - personalityDay(morning)).toBe(1);
    expect(personalityDay(new Date(2026, 11, 28, 23, 59))).toBe(personalityDay(morning));
  });
});
