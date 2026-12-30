import { describe, expect, test } from 'bun:test';
import { detectShellKind } from '../../../packages/client/src/lib/detect-shell-kind';
import { defaultBinding } from '../../../packages/client/src/lib/document/default-binding';
import { defaultDictationLanguage } from '../../../packages/client/src/lib/document/default-dictation-language';
import { effectiveBinding } from '../../../packages/client/src/lib/document/effective-binding';
import { findShortcutConflicts } from '../../../packages/client/src/lib/document/find-shortcut-conflicts';
import { matchShortcut } from '../../../packages/client/src/lib/document/match-shortcut';
import { shortcutById } from '../../../packages/client/src/lib/document/shortcut-by-id';
import { paragraphAlignForKeyEvent } from '../../../packages/client/src/lib/paragraph-align-for-key-event';

describe('detectShellKind', () => {
  test('native only with the Tauri bridge present', () => {
    expect(detectShellKind({})).toBe('web');
    expect(detectShellKind({ ['__TAURI_INTERNALS__']: {} })).toBe('native');
  });
});

describe('paragraph align shortcut (TODO 55)', () => {
  const codes = [
    ['KeyL', 'left'],
    ['KeyE', 'center'],
    ['KeyR', 'right'],
    ['KeyJ', 'justify'],
  ] as const;
  test('native shell keeps Word Mod+L/E/R/J', () => {
    for (const [code, align] of codes) {
      expect(paragraphAlignForKeyEvent({ ctrlKey: true, code }, 'native')).toBe(align);
      expect(paragraphAlignForKeyEvent({ metaKey: true, code }, 'native')).toBe(align);
      expect(
        paragraphAlignForKeyEvent({ ctrlKey: true, altKey: true, shiftKey: true, code }, 'native'),
      ).toBeNull();
    }
  });
  test('web shell remaps to Mod+Alt+Shift+L/E/R/J (Mod+L/J browser-reserved)', () => {
    for (const [code, align] of codes) {
      expect(paragraphAlignForKeyEvent({ ctrlKey: true, code }, 'web')).toBeNull();
      expect(
        paragraphAlignForKeyEvent({ ctrlKey: true, altKey: true, shiftKey: true, code }, 'web'),
      ).toBe(align);
    }
    expect(
      paragraphAlignForKeyEvent({ altKey: true, shiftKey: true, code: 'KeyL' }, 'web'),
    ).toBeNull();
    expect(
      paragraphAlignForKeyEvent({ ctrlKey: true, altKey: true, code: 'KeyL' }, 'web'),
    ).toBeNull();
  });
});

describe('document catalogue shell-aware align defaults (TODO 55)', () => {
  test('web defaults remapped, native defaults Word, no conflicts either shell', () => {
    const left = shortcutById('document.align-left');
    if (!left) throw new Error('align-left missing');
    expect(defaultBinding(left, 'web')).toBe('mod+alt+shift+l');
    expect(defaultBinding(left, 'native')).toBe('mod+l');
    expect(effectiveBinding(left, {}, 'web')).toBe('mod+alt+shift+l');
    expect(matchShortcut('mod+alt+shift+j', {}, 'document', 'web')?.slug).toBe('align-justify');
    expect(matchShortcut('mod+j', {}, 'document', 'web')).toBeNull();
    expect(matchShortcut('mod+j', {}, 'document', 'native')?.slug).toBe('align-justify');
    expect(matchShortcut('mod+alt+shift+j', {}, 'document', 'native')).toBeNull();
    expect(findShortcutConflicts({}, 'web')).toEqual([]);
    expect(findShortcutConflicts({}, 'native')).toEqual([]);
  });
  test('user override wins in both shells', () => {
    const overrides = { 'document.align-left': 'mod+alt+shift+u' };
    expect(matchShortcut('mod+alt+shift+u', overrides, 'document', 'web')?.slug).toBe('align-left');
    expect(matchShortcut('mod+alt+shift+u', overrides, 'document', 'native')?.slug).toBe(
      'align-left',
    );
  });
});

describe('defaultDictationLanguage (anyone first run)', () => {
  test('exact tag, then primary subtag, then English', () => {
    expect(defaultDictationLanguage(['sk-SK'])).toBe('sk-SK');
    expect(defaultDictationLanguage(['cs'])).toBe('cs-CZ');
    expect(defaultDictationLanguage(['en-US', 'sk-SK'])).toBe('en-US');
    expect(defaultDictationLanguage(['pl-PL', 'de-AT'])).toBe('de-DE');
    expect(defaultDictationLanguage(['pl-PL'])).toBe('en-GB');
    expect(defaultDictationLanguage([])).toBe('en-GB');
  });
});
