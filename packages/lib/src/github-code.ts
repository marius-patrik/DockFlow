/**
 * Pure helpers for GitHub code browsing (parity slice 8,
 * .agents/requirements/github.md §3): Monaco language detection, CSV/TSV and
 * notebook previews, language-share maths, permalinks and clone
 * commands. No I/O — unit-tested in .dev/tests/unit/github-code.test.ts.
 * URLs follow the connected host (github.com or GHES, slice 41).
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { IMAGE_EXTENSIONS as REGISTRY_IMAGE_EXTENSIONS } from './file-types';
import { GITHUB_DOTCOM, githubWebOrigin, normalizeGithubHostname } from './github-enterprise';

function originFor(hostname?: string | null): string {
  try {
    return githubWebOrigin(hostname ?? GITHUB_DOTCOM);
  } catch {
    return githubWebOrigin(GITHUB_DOTCOM);
  }
}

export const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'json',
  md: 'markdown',
  markdown: 'markdown',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  py: 'python',
  rb: 'ruby',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  kts: 'kotlin',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cxx: 'cpp',
  cc: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  sh: 'shell',
  bash: 'shell',
  zsh: 'shell',
  ps1: 'powershell',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'ini',
  ini: 'ini',
  xml: 'xml',
  svg: 'xml',
  sql: 'sql',
  lua: 'lua',
  pl: 'perl',
  r: 'r',
  scala: 'scala',
  hs: 'haskell',
  ex: 'elixir',
  exs: 'elixir',
  erl: 'erlang',
  clj: 'clojure',
  dart: 'dart',
  vue: 'html',
  svelte: 'html',
  dockerfile: 'dockerfile',
  tf: 'hcl',
  proto: 'proto',
  graphql: 'graphql',
  gql: 'graphql',
};

export const LANGUAGE_BY_FILENAME: Record<string, string> = {
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  'cmakelists.txt': 'cmake',
  '.gitignore': 'ignore',
  '.env': 'ini',
  'go.mod': 'go',
  'cargo.toml': 'ini',
};

/** Monaco language id for a repository path ('plaintext' fallback). */
export function monacoLanguageForPath(path: string): string {
  const name = path.split('/').pop()?.toLowerCase() ?? '';
  if (LANGUAGE_BY_FILENAME[name]) return LANGUAGE_BY_FILENAME[name];
  const extension = name.includes('.') ? (name.split('.').pop() ?? '') : '';
  return LANGUAGE_BY_EXTENSION[extension] ?? 'plaintext';
}

export type FilePreviewKind =
  'markdown' | 'image' | 'csv' | 'notebook' | 'pdf' | 'geojson' | 'stl' | 'code' | 'binary';

// Derived from the canonical registry (#1818); svg previews as an
// image here even though explorer routing sends it to Illustrator.
export const IMAGE_EXTENSIONS = new Set([...REGISTRY_IMAGE_EXTENSIONS, 'svg']);

/** How the file view renders a path before looking at its bytes. */
export function filePreviewKind(path: string): FilePreviewKind {
  const name = path.split('/').pop()?.toLowerCase() ?? '';
  const extension = name.includes('.') ? (name.split('.').pop() ?? '') : '';
  if (extension === 'md' || extension === 'markdown') return 'markdown';
  if (IMAGE_EXTENSIONS.has(extension)) return 'image';
  if (extension === 'csv' || extension === 'tsv') return 'csv';
  if (extension === 'ipynb') return 'notebook';
  if (extension === 'pdf') return 'pdf';
  if (extension === 'geojson') return 'geojson';
  if (extension === 'stl') return 'stl';
  return 'code';
}

/**
 * Parse CSV/TSV text into rows of cells (RFC 4180 quoting: double
 * quotes, embedded delimiters/newlines, "" escapes). Capped so a huge
 * file cannot flood the preview.
 */
export function parseDelimited(
  text: string,
  delimiter: ',' | '\t',
  maxRows = 200,
  maxColumns = 32,
): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const pushCell = () => {
    if (row.length < maxColumns) row.push(cell);
    cell = '';
  };
  const pushRow = () => {
    pushCell();
    if (row.some((value) => value !== '')) rows.push(row);
    row = [];
  };
  for (let index = 0; index < text.length && rows.length < maxRows; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === delimiter) {
      pushCell();
    } else if (char === '\n') {
      pushRow();
    } else if (char !== '\r') {
      cell += char;
    }
  }
  if (rows.length < maxRows && (cell !== '' || row.length > 0)) pushRow();
  return rows;
}

export interface NotebookCell {
  type: 'markdown' | 'code' | 'raw';
  source: string;
  language: string | null;
}

/** Extract renderable cells from .ipynb JSON; empty on invalid input. */
export function parseNotebook(text: string, maxCells = 100): NotebookCell[] {
  try {
    const parsed = JSON.parse(text) as {
      cells?: Array<{
        cell_type?: string;
        source?: string | string[];
        metadata?: { language?: string };
      }>;
      metadata?: {
        language_info?: { name?: string | undefined };
        kernelspec?: { language?: string };
      };
    };
    const fallbackLanguage =
      parsed.metadata?.language_info?.name ?? parsed.metadata?.kernelspec?.language ?? null;
    return (parsed.cells ?? []).slice(0, maxCells).map((cell) => ({
      type: cell.cell_type === 'markdown' ? 'markdown' : cell.cell_type === 'raw' ? 'raw' : 'code',
      source: Array.isArray(cell.source) ? cell.source.join('') : (cell.source ?? ''),
      language: cell.metadata?.language ?? fallbackLanguage,
    }));
  } catch (error) {
    ignoreCaughtError('parse notebook', error, 'unparseable JSON is the invalid-input outcome');
    return [];
  }
}

export interface LanguageShare {
  name: string;
  bytes: number;
  percent: number;
}

/** Language byte counts → sorted shares; tiny tails fold into "Other". */
export function languageShares(languages: Record<string, number>, maxEntries = 8): LanguageShare[] {
  const entries = Object.entries(languages)
    .filter(([, bytes]) => bytes > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (total === 0) return [];
  const head = entries.slice(0, maxEntries);
  const tailBytes = entries.slice(maxEntries).reduce((sum, [, bytes]) => sum + bytes, 0);
  const shares = head.map(([name, bytes]) => ({
    name,
    bytes,
    percent: Math.round((bytes / total) * 1000) / 10,
  }));
  if (tailBytes > 0) {
    shares.push({
      name: 'Other',
      bytes: tailBytes,
      percent: Math.round((tailBytes / total) * 1000) / 10,
    });
  }
  return shares;
}

/** Blob permalink on the connected host, optionally pinned to lines. */
export function filePermalink(
  fullName: string,
  ref: string,
  path: string,
  lineStart?: number,
  lineEnd?: number,
  hostname?: string | null,
): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const anchor =
    lineStart && lineStart > 0
      ? `#L${lineStart}${lineEnd && lineEnd > lineStart ? `-L${lineEnd}` : ''}`
      : '';
  return `${originFor(hostname)}/${fullName}/blob/${encodeURIComponent(ref)}/${encodedPath}${anchor}`;
}

/** Raw-content URL for a file at a ref (GHES serves it under /raw). */
export function rawFileUrl(
  fullName: string,
  ref: string,
  path: string,
  hostname?: string | null,
): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  let host = GITHUB_DOTCOM;
  try {
    host = normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    host = GITHUB_DOTCOM;
  }
  return host === GITHUB_DOTCOM
    ? `https://raw.githubusercontent.com/${fullName}/${encodeURIComponent(ref)}/${encodedPath}`
    : `${originFor(host)}/${fullName}/raw/${encodeURIComponent(ref)}/${encodedPath}`;
}

export interface CloneCommands {
  https: string;
  ssh: string;
  cli: string;
}

/** Clone URLs/commands for the repo-home Code menu, on the connected host. */
export function cloneCommands(fullName: string, hostname?: string | null): CloneCommands {
  let host = GITHUB_DOTCOM;
  try {
    host = normalizeGithubHostname(hostname ?? GITHUB_DOTCOM);
  } catch {
    host = GITHUB_DOTCOM;
  }
  const sshHost = host.split(':')[0];
  return {
    https: `${originFor(host)}/${fullName}.git`,
    ssh: `git@${sshHost}:${fullName}.git`,
    cli:
      host === GITHUB_DOTCOM
        ? `gh repo clone ${fullName}`
        : `GH_HOST=${host} gh repo clone ${fullName}`,
  };
}

/** Deterministic colour per language name for the languages bar. */
export function languageColor(name: string): string {
  const known: Record<string, string> = {
    TypeScript: '#3178c6',
    JavaScript: '#f1e05a',
    Python: '#3572A5',
    Rust: '#dea584',
    Go: '#00ADD8',
    HTML: '#e34c26',
    CSS: '#563d7c',
    Shell: '#89e051',
    Java: '#b07219',
    'C++': '#f34b7d',
    C: '#555555',
    'C#': '#178600',
    Ruby: '#701516',
    PHP: '#4F5D95',
    Swift: '#F05138',
    Kotlin: '#A97BFF',
    Other: '#8b949e',
  };
  if (known[name]) return known[name];
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360} 55% 55%)`;
}
