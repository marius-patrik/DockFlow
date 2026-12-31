import { describe, expect, test } from 'bun:test';
import { EDITOR_SETTING_KEYS } from '@dockflow/plugin-code/functions/editor-options/editor-setting-keys';
import { resolveEditorSettingsOptions } from '@dockflow/plugin-code/functions/editor-options/resolve-editor-settings-options';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import schemaJsonYaml from '../../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

describe('resolveEditorSettingsOptions', () => {
  test('empty values reproduce stock Dockflow editor options', () => {
    const options = resolveEditorSettingsOptions({});
    expect(options.fontFamily).toBeUndefined();
    expect(options.lineHeight).toBeUndefined();
    expect(options.minimap.maxColumn).toBeUndefined();
    expect(options.fontLigatures).toBe(true);
    expect(options.smoothScrolling).toBe(true);
    expect(options.scrollBeyondLastLine).toBe(false);
    expect(options.renderWhitespace).toBe('selection');
    expect(options.renderControlCharacters).toBe(false);
    expect(options.bracketPairColorization.enabled).toBe(true);
    expect(options.guides).toEqual({
      indentation: true,
      bracketPairs: true,
      bracketPairsHorizontal: false,
      highlightActiveIndentation: true,
    });
    expect(options.stickyScroll.enabled).toBe(true);
    expect(options.inlayHints.enabled).toBe('on');
    expect(options.hover.delay).toBe(300);
    expect(options.occurrencesHighlight).toBe('singleFile');
    expect(options.matchBrackets).toBe('always');
    expect(options.formatOnType).toBe(false);
    expect(options.minimap).toEqual({
      enabled: false,
      renderCharacters: false,
      autohide: 'none',
      side: 'right',
      showSlider: 'mouseover',
    });
    expect(options.guides.highlightActiveIndentation).toBe(true);
    expect(options.accessibilitySupport).toBe('auto');
    expect(options.inlineSuggest.enabled).toBe(true);
    expect(options.mouseWheelZoom).toBe(false);
    expect(options.fastScrollSensitivity).toBe(5);
    expect(options.multiCursorModifier).toBe('alt');
    expect(options.find).toEqual({
      seedSearchStringFromSelection: 'always',
      autoFindInSelection: 'multiline',
    });
  });

  test('explicit values win, including VS Code profile data', () => {
    const options = resolveEditorSettingsOptions({
      'editor.fontFamily': ' Consolas, monospace ',
      'editor.lineHeight': 1.5,
      'editor.renderControlCharacters': true,
      'editor.scrollBeyondLastLine': true,
      'editor.minimapRenderCharacters': true,
      'editor.minimapMaxColumn': 80,
      'editor.inlayHints': 'offUnlessPressed',
      'editor.hoverDelay': 500,
      'editor.guidesHighlightActiveIndentation': 'off',
      'editor.findAutoFindInSelection': 'never',
      'editor.multiCursorModifier': 'ctrlCmd',
    });
    expect(options.fontFamily).toBe('Consolas, monospace');
    expect(options.lineHeight).toBe(1.5);
    expect(options.renderControlCharacters).toBe(true);
    expect(options.scrollBeyondLastLine).toBe(true);
    expect(options.minimap.renderCharacters).toBe(true);
    expect(options.minimap.maxColumn).toBe(80);
    expect(options.inlayHints.enabled).toBe('offUnlessPressed');
    expect(options.hover.delay).toBe(500);
    expect(options.guides.highlightActiveIndentation).toBe(false);
    expect(options.find.autoFindInSelection).toBe('never');
    expect(options.multiCursorModifier).toBe('ctrlCmd');
  });

  test('junk values fall back and numbers clamp', () => {
    const options = resolveEditorSettingsOptions({
      'editor.fontFamily': '   ',
      'editor.lineHeight': -2,
      'editor.renderWhitespace': 'sometimes',
      'editor.folding': 'yes',
      'editor.hoverDelay': 99999,
      'editor.minimapMaxColumn': 0,
      'editor.cursorSmoothCaretAnimation': 'fast',
    });
    expect(options.fontFamily).toBeUndefined();
    expect(options.lineHeight).toBeUndefined();
    expect(options.renderWhitespace).toBe('selection');
    expect(options.folding).toBe(true);
    expect(options.hover.delay).toBe(2000);
    expect(options.minimap.maxColumn).toBeUndefined();
    expect(options.cursorSmoothCaretAnimation).toBe('on');
  });
});

describe('editor options depth', () => {
  test('word wrap enum, legacy booleans and junk', () => {
    expect(resolveEditorSettingsOptions({ 'editor.wordWrap': 'bounded' }).wordWrap).toBe('bounded');
    expect(resolveEditorSettingsOptions({ 'editor.wordWrap': false }).wordWrap).toBe('off');
    expect(resolveEditorSettingsOptions({ 'editor.wordWrap': true }).wordWrap).toBe('on');
    expect(resolveEditorSettingsOptions({ 'editor.wordWrap': 'sometimes' }).wordWrap).toBe('on');
  });

  test('line numbers, glyph margin, overview ruler, minimap placement', () => {
    const options = resolveEditorSettingsOptions({
      'editor.lineNumbers': 'relative',
      'editor.glyphMargin': false,
      'editor.overviewRuler': false,
      'editor.renderLineHighlight': 'all',
      'editor.minimap': true,
      'editor.minimapSide': 'left',
      'editor.minimapScale': 2,
      'editor.minimapShowSlider': 'always',
      'editor.cursorWidth': 4,
      'editor.wordWrapColumn': 120,
      'editor.wrappingIndent': 'deepIndent',
      'editor.unicodeHighlightInvisible': false,
      'editor.guidesBracketPairsHorizontal': true,
      'editor.scrollBeyondLastColumn': 999,
      'editor.dragAndDrop': false,
    });
    expect(options.lineNumbers).toBe('relative');
    expect(options.glyphMargin).toBe(false);
    expect(options.overviewRuler).toBe(false);
    expect(options.renderLineHighlight).toBe('all');
    expect(options.minimap).toMatchObject({
      enabled: true,
      side: 'left',
      scale: 2,
      showSlider: 'always',
    });
    expect(options.cursorWidth).toBe(4);
    expect(options.wordWrapColumn).toBe(120);
    expect(options.wrappingIndent).toBe('deepIndent');
    expect(options.unicodeHighlight.invisibleCharacters).toBe(false);
    expect(options.guides.bracketPairsHorizontal).toBe(true);
    expect(options.scrollBeyondLastColumn).toBe(50);
    expect(options.dragAndDrop).toBe(false);
  });
});

describe('editor settings contract', () => {
  const sections = (schemaJson as { sections: { fields: { key: string; default?: unknown }[] }[] })
    .sections;
  const fields = new Map(
    sections.flatMap((section) => section.fields).map((field) => [field.key, field]),
  );

  test('every editor setting key has a schema field and is theme-managed', () => {
    for (const key of EDITOR_SETTING_KEYS) {
      expect(fields.has(key)).toBe(true);
      expect(THEME_MANAGED_KEYS).toContain(key);
    }
  });

  test('schema defaults resolve to the stock options', () => {
    const values: Record<string, unknown> = {};
    for (const key of EDITOR_SETTING_KEYS) values[key] = fields.get(key)?.default;
    expect(resolveEditorSettingsOptions(values)).toEqual(resolveEditorSettingsOptions({}));
  });
});
