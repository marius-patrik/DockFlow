import { describe, expect, test } from 'bun:test';
import { editorPreviewModel } from '@dockflow/plugin-code/functions/editor-options/editor-preview-model';

describe('editorPreviewModel', () => {
  test('defaults render sample with two-space indent, wrap on, minimap off', () => {
    const model = editorPreviewModel({});
    expect(model.tabSize).toBe(2);
    expect(model.lines[1]?.startsWith('  const')).toBe(true);
    expect(model.wordWrap).toBe(true);
    expect(model.minimap).toBe(false);
  });

  test('tab size, tabs, minimap side and line numbers follow settings', () => {
    const model = editorPreviewModel({
      'editor.tabSize': 4,
      'editor.insertSpaces': true,
      'editor.minimap': true,
      'editor.minimapSide': 'left',
      'editor.lineNumbers': 'relative',
      'editor.wordWrap': 'off',
      'editor.renderWhitespace': 'all',
    });
    expect(model.lines[1]?.startsWith('    const')).toBe(true);
    expect(model.minimap).toBe(true);
    expect(model.minimapSide).toBe('left');
    expect(model.lineNumbers).toBe('relative');
    expect(model.wordWrap).toBe(false);
    expect(model.renderWhitespace).toBe(true);
    const tabs = editorPreviewModel({ 'editor.insertSpaces': false });
    expect(tabs.lines[1]?.startsWith('\tconst')).toBe(true);
  });

  test('junk tab size clamps into range', () => {
    expect(editorPreviewModel({ 'editor.tabSize': 99 }).tabSize).toBe(8);
    expect(editorPreviewModel({ 'editor.tabSize': 'x' }).tabSize).toBe(2);
  });
});
