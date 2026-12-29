import { describe, expect, test } from 'bun:test';
import { decideComposerEnter } from '../../../packages/client/src/lib/send-key/decide-composer-enter';
import { resolveSendKeyMode } from '../../../packages/client/src/lib/send-key/resolve-send-key-mode';
import type { ComposerKeyEvent } from '../../../packages/client/src/lib/send-key/send-key-types';

function key(overrides: Partial<ComposerKeyEvent> = {}): ComposerKeyEvent {
  return {
    key: 'Enter',
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    isComposing: false,
    ...overrides,
  };
}

describe('resolveSendKeyMode', () => {
  test('only the deliberate mode opts in; junk is stock', () => {
    expect(resolveSendKeyMode('mod-enter')).toBe('mod-enter');
    expect(resolveSendKeyMode('enter')).toBe('enter');
    expect(resolveSendKeyMode(undefined)).toBe('enter');
    expect(resolveSendKeyMode(null)).toBe('enter');
    expect(resolveSendKeyMode('ctrl-enter')).toBe('enter');
    expect(resolveSendKeyMode(42)).toBe('enter');
  });
});

describe('decideComposerEnter — enter mode (stock)', () => {
  test('Enter sends, Shift+Enter adds a line', () => {
    expect(decideComposerEnter('enter', key())).toBe('send');
    expect(decideComposerEnter('enter', key({ shiftKey: true }))).toBe('newline');
  });

  test('Cmd/Ctrl+Enter sends; Shift always adds a line', () => {
    expect(decideComposerEnter('enter', key({ metaKey: true }))).toBe('send');
    expect(decideComposerEnter('enter', key({ ctrlKey: true }))).toBe('send');
    expect(decideComposerEnter('enter', key({ ctrlKey: true, shiftKey: true }))).toBe('newline');
  });
});

describe('decideComposerEnter — mod-enter mode', () => {
  test('Enter adds a line; only Cmd/Ctrl+Enter sends', () => {
    expect(decideComposerEnter('mod-enter', key())).toBe('newline');
    expect(decideComposerEnter('mod-enter', key({ shiftKey: true }))).toBe('newline');
    expect(decideComposerEnter('mod-enter', key({ metaKey: true }))).toBe('send');
    expect(decideComposerEnter('mod-enter', key({ ctrlKey: true }))).toBe('send');
    expect(decideComposerEnter('mod-enter', key({ metaKey: true, shiftKey: true }))).toBe(
      'newline',
    );
  });
});

describe('decideComposerEnter — never sends', () => {
  test('IME composition Enter confirms the candidate, never sends', () => {
    expect(decideComposerEnter('enter', key({ isComposing: true }))).toBe('ignore');
    expect(decideComposerEnter('mod-enter', key({ isComposing: true, metaKey: true }))).toBe(
      'ignore',
    );
  });

  test('Alt+Enter adds a line in both modes', () => {
    expect(decideComposerEnter('enter', key({ altKey: true }))).toBe('newline');
    expect(decideComposerEnter('mod-enter', key({ altKey: true, metaKey: true }))).toBe('newline');
  });

  test('non-Enter keys are ignored', () => {
    expect(decideComposerEnter('enter', key({ key: 'a' }))).toBe('ignore');
    expect(decideComposerEnter('mod-enter', key({ key: 'Tab', metaKey: true }))).toBe('ignore');
  });
});
