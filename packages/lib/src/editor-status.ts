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

export function indentationLabel(tabSize: number, insertSpaces = true): string {
  return insertSpaces ? `Spaces: ${tabSize}` : `Tab Size: ${tabSize}`;
}

/**
 * Convert leading indentation between tabs and spaces (the indentation
 * picker's Convert actions). Only the leading whitespace run of each
 * line changes; line endings and interior whitespace are preserved.
 * Spaces-to-tabs groups full tab-size runs, keeping any remainder.
 */
export function convertIndentation(
  content: string,
  to: 'spaces' | 'tabs',
  tabSize: number,
): string {
  const size = Math.min(8, Math.max(1, Math.round(tabSize) || 2));
  return content
    .split('\n')
    .map((line) => {
      const match = /^[ \t]+/.exec(line);
      if (!match) return line;
      const indent = match[0];
      const rest = line.slice(indent.length);
      if (to === 'spaces') {
        return indent.replace(/\t/g, ' '.repeat(size)) + rest;
      }
      const width = indent.replace(/\t/g, ' '.repeat(size)).length;
      return '\t'.repeat(Math.floor(width / size)) + ' '.repeat(width % size) + rest;
    })
    .join('\n');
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
  dockerfile: 'Dockerfile',
  dotenv: 'DotEnv',
  ignore: 'Ignore',
  xml: 'XML',
  ini: 'INI',
  powershell: 'PowerShell',
  php: 'PHP',
  ruby: 'Ruby',
  swift: 'Swift',
  kotlin: 'Kotlin',
  scala: 'Scala',
  lua: 'Lua',
  perl: 'Perl',
  r: 'R',
  graphql: 'GraphQL',
  proto: 'Protocol Buffers',
  vue: 'Vue',
  svelte: 'Svelte',
};

export function languageDisplayName(language: string): string {
  return LANGUAGE_NAMES[language] ?? language;
}

/** Language modes the status-bar picker offers, sorted by display name. */
export const EDITOR_LANGUAGES: readonly string[] = Object.keys(LANGUAGE_NAMES).sort((a, b) =>
  languageDisplayName(a).localeCompare(languageDisplayName(b)),
);

/**
 * Per-file language-mode overrides (`editor.languageOverrides`, path ->
 * Monaco language id), set from the status-bar language picker. Stored
 * as a settings extra so they persist per account like VS Code's
 * files.associations; unknown shapes read as no overrides.
 */
export function parseLanguageOverrides(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const overrides: Record<string, string> = {};
  for (const [path, language] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof language === 'string' && language in LANGUAGE_NAMES && path.length <= 1024) {
      overrides[path] = language;
    }
  }
  return overrides;
}

export function resolveEditorLanguage(
  overrides: Record<string, string>,
  path: string,
  detected: string,
): string {
  return overrides[path] ?? detected;
}

/**
 * Encodings the status-bar picker offers; ids match the server codec
 * (`packages/server/src/file-encoding.ts`, files.read/write `encoding` input).
 */
export const EDITOR_ENCODINGS = [
  { id: 'utf8', label: 'UTF-8' },
  { id: 'utf8bom', label: 'UTF-8 with BOM' },
  { id: 'utf16le', label: 'UTF-16 LE' },
  { id: 'utf16be', label: 'UTF-16 BE' },
  { id: 'windows1250', label: 'Windows 1250' },
  { id: 'windows1252', label: 'Windows 1252' },
  { id: 'iso88591', label: 'ISO 8859-1' },
  { id: 'iso88592', label: 'ISO 8859-2' },
] as const;

export type EditorEncoding = (typeof EDITOR_ENCODINGS)[number]['id'];

export function encodingLabel(id: string): string {
  return EDITOR_ENCODINGS.find((entry) => entry.id === id)?.label ?? id;
}
