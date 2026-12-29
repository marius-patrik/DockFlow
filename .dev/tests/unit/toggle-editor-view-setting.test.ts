import { describe, expect, test } from 'bun:test';
import { toggleEditorViewSetting } from '../../../packages/client/src/lib/editor-options/toggle-editor-view-setting';

describe('toggleEditorViewSetting', () => {
  test('minimap flips on from unset/off and off from on', () => {
    expect(toggleEditorViewSetting('editor.minimap', undefined)).toBe(true);
    expect(toggleEditorViewSetting('editor.minimap', false)).toBe(true);
    expect(toggleEditorViewSetting('editor.minimap', true)).toBe(false);
  });

  test('word wrap toggles off from any wrapping mode and on from off', () => {
    expect(toggleEditorViewSetting('editor.wordWrap', undefined)).toBe('off');
    expect(toggleEditorViewSetting('editor.wordWrap', 'on')).toBe('off');
    expect(toggleEditorViewSetting('editor.wordWrap', 'bounded')).toBe('off');
    expect(toggleEditorViewSetting('editor.wordWrap', 'wordWrapColumn')).toBe('off');
    expect(toggleEditorViewSetting('editor.wordWrap', 'off')).toBe('on');
  });
});
