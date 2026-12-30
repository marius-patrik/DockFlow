import { languageDisplayName } from './language-display-name';

export interface CursorState {
  line: number;
  column: number;
  /** Characters in the primary selection (0 = caret only). */
  selected: number;
}

export type Eol = 'LF' | 'CRLF';

export const LANGUAGE_NAMES: Record<string, string> = {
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

/** Language modes the status-bar picker offers, sorted by display name. */
export const EDITOR_LANGUAGES: readonly string[] = Object.keys(LANGUAGE_NAMES).sort((a, b) =>
  languageDisplayName(a).localeCompare(languageDisplayName(b)),
);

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
