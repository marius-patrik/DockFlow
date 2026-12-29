import { describe, expect, test } from 'bun:test';
import { resolvePreferredLanguage } from '../../../packages/client/src/lib/resolve-preferred-language';

describe('resolvePreferredLanguage', () => {
  test('picks the first supported primary subtag', () => {
    expect(resolvePreferredLanguage(['cs-CZ', 'en'])).toBe('cs');
    expect(resolvePreferredLanguage(['sk-SK'])).toBe('sk');
    expect(resolvePreferredLanguage(['en-GB', 'cs'])).toBe('en');
  });

  test('skips unsupported preferences', () => {
    expect(resolvePreferredLanguage(['de-DE', 'fr', 'sk'])).toBe('sk');
  });

  test('normalises case and separators', () => {
    expect(resolvePreferredLanguage(['CS_cz'])).toBe('cs');
  });

  test('falls back to English when nothing matches', () => {
    expect(resolvePreferredLanguage(['de-DE'])).toBe('en');
    expect(resolvePreferredLanguage([])).toBe('en');
    expect(resolvePreferredLanguage(undefined)).toBe('en');
  });
});
