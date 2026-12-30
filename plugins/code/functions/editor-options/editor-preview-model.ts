import { resolveEditorSettingsOptions } from '@dockflow/plugin-code/functions/editor-options/resolve-editor-settings-options';

/** Live model for the Editor settings preview (UX §20 Code editor P1). */
export interface EditorPreviewModel {
  fontFamily: string;
  fontLigatures: boolean;
  lineHeight: number;
  tabSize: number;
  insertSpaces: boolean;
  wordWrap: boolean;
  minimap: boolean;
  minimapSide: 'right' | 'left';
  lineNumbers: 'on' | 'off' | 'relative' | 'interval';
  renderWhitespace: boolean;
  guides: boolean;
  cursorStyle: string;
  lines: string[];
}

const SAMPLE = [
  'export function greet(name: string) {',
  '\tconst message = `hello, ${name}`;',
  '\tif (name.length > 0) return message;',
  '\treturn "hello, world"; // fallback greeting for anonymous visitors',
  '}',
];

export function editorPreviewModel(values: Record<string, unknown>): EditorPreviewModel {
  const options = resolveEditorSettingsOptions(values);
  const tabSizeRaw = values['editor.tabSize'];
  const tabSize =
    typeof tabSizeRaw === 'number' && Number.isFinite(tabSizeRaw)
      ? Math.min(8, Math.max(1, Math.round(tabSizeRaw)))
      : 2;
  const insertSpaces = values['editor.insertSpaces'] !== false;
  const indent = insertSpaces ? ' '.repeat(tabSize) : '\t';
  return {
    fontFamily: options.fontFamily ?? 'var(--font-mono)',
    fontLigatures: options.fontLigatures,
    lineHeight: options.lineHeight ?? 1.5,
    tabSize,
    insertSpaces,
    wordWrap: options.wordWrap !== 'off',
    minimap: options.minimap.enabled,
    minimapSide: options.minimap.side,
    lineNumbers: options.lineNumbers,
    renderWhitespace: options.renderWhitespace !== 'none',
    guides: options.guides.indentation,
    cursorStyle: options.cursorStyle,
    lines: SAMPLE.map((line) => line.replace(/^\t/, indent)),
  };
}
