/**
 * Pure helpers for the editor status-bar items (VS Code parity slice 6,
 * general customisation): cursor readout, indentation label/cycle, EOL
 * detection/conversion and language display names. The Editor panel
 * contributes these as toolbar `status` items; any profile placing the
 * `panel-status` element in its status bar gets them.
 */

export interface CursorState {
  line: number;
  column: number;
  /** Characters in the primary selection (0 = caret only). */
  selected: number;
}

export function formatCursor(cursor: CursorState): string {
  const base = `Ln ${cursor.line}, Col ${cursor.column}`;
  return cursor.selected > 0 ? `${base} (${cursor.selected} selected)` : base;
}

/** Tab-size cycle for the indentation status item click. */
export function nextTabSize(current: number): number {
  const sizes = [2, 4, 8];
  const index = sizes.indexOf(current);
  return sizes[(index + 1) % sizes.length] ?? 2;
}

export function indentationLabel(tabSize: number): string {
  return `Spaces: ${tabSize}`;
}

export type Eol = 'LF' | 'CRLF';

/** Dominant line ending; LF when the buffer has no newline yet. */
export function detectEol(content: string): Eol {
  const crlf = content.split('\r\n').length - 1;
  const lf = content.split('\n').length - 1 - crlf;
  return crlf > lf ? 'CRLF' : 'LF';
}

export function convertEol(content: string, eol: Eol): string {
  const normalized = content.replace(/\r\n/g, '\n');
  return eol === 'CRLF' ? normalized.replace(/\n/g, '\r\n') : normalized;
}

const LANGUAGE_NAMES: Record<string, string> = {
  typescript: 'TypeScript',
  typescriptreact: 'TypeScript React',
  javascript: 'JavaScript',
  javascriptreact: 'JavaScript React',
  json: 'JSON',
  jsonc: 'JSON with Comments',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  markdown: 'Markdown',
  python: 'Python',
  rust: 'Rust',
  go: 'Go',
  c: 'C',
  cpp: 'C++',
  csharp: 'C#',
  java: 'Java',
  shell: 'Shell Script',
  yaml: 'YAML',
  toml: 'TOML',
  sql: 'SQL',
  plaintext: 'Plain Text',
};

export function languageDisplayName(language: string): string {
  return LANGUAGE_NAMES[language] ?? language;
}
