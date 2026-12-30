import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import {
  vectorHyphenation,
  vectorPluginsFolder,
} from '../../../plugins/vector/functions/illustrator/preferences';

describe('vector Hyphens / Plug-ins preferences (row 42)', () => {
  test('stock preferences are a no-op for stock and explicit paragraphs', () => {
    const prefs = defaultVectorPreferences();
    expect(vectorHyphenation(prefs, { hyphenate: false, language: 'en' })).toEqual({
      hyphenate: false,
      language: 'en',
    });
    expect(vectorHyphenation(prefs, { hyphenate: true, language: 'cs' })).toEqual({
      hyphenate: true,
      language: 'cs',
    });
    expect(vectorPluginsFolder(prefs)).toBe('');
  });

  test('hyphenate=false preference is a global off switch', () => {
    const prefs = defaultVectorPreferences();
    prefs.hyphens.hyphenate = false;
    expect(vectorHyphenation(prefs, { hyphenate: true, language: 'cs' })).toEqual({
      hyphenate: false,
      language: 'cs',
    });
  });

  test('non-default language supplies stock paragraphs, explicit language wins', () => {
    const prefs = defaultVectorPreferences();
    prefs.hyphens.language = 'cs-CZ';
    expect(vectorHyphenation(prefs, { hyphenate: true, language: 'en' }).language).toBe('cs-CZ');
    expect(vectorHyphenation(prefs, { hyphenate: true, language: 'sk' }).language).toBe('sk');
  });

  test('invalid preference language is refused', () => {
    const prefs = defaultVectorPreferences();
    for (const bad of ['', 'not a tag!', 'x', 'en_GB', '../cs']) {
      prefs.hyphens.language = bad;
      expect(vectorHyphenation(prefs, { hyphenate: true, language: 'en' }).language).toBe('en');
    }
  });

  test('plug-ins folder trims, caps, and refuses control characters', () => {
    const prefs = defaultVectorPreferences();
    prefs.scratch.pluginsFolder = '  /opt/plugins  ';
    expect(vectorPluginsFolder(prefs)).toBe('/opt/plugins');
    prefs.scratch.pluginsFolder = 'x'.repeat(300);
    expect(vectorPluginsFolder(prefs).length).toBe(200);
    prefs.scratch.pluginsFolder = '/opt/\u0000plugins';
    expect(vectorPluginsFolder(prefs)).toBe('');
  });
});
