export const PANDOC_VERSION = '3.8.2.1';

export const MAX_INPUT_BYTES = 20 * 1024 * 1024;

export const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

export const PANDOC_TIMEOUT_MS = 30_000;

export const TYPST_TIMEOUT_MS = 60_000;

export class DocumentToolError extends Error {
  readonly code: 'missing' | 'failed' | 'timeout' | 'too-large';
  constructor(code: DocumentToolError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

export interface RunResult {
  stdout: Buffer;
  stderr: string;
}

export const PANDOC_FORMATS = [
  'markdown',
  'html',
  'latex',
  'typst',
  'docx',
  'odt',
  'plain',
] as const;

export type PandocFormat = (typeof PANDOC_FORMATS)[number];

export const BINARY_FORMATS = new Set<PandocFormat>(['docx', 'odt']);

export const EXTENSIONS: Record<PandocFormat, string> = {
  markdown: 'md',
  html: 'html',
  latex: 'tex',
  typst: 'typ',
  docx: 'docx',
  odt: 'odt',
  plain: 'txt',
};

export interface PandocConvertOptions {
  from: PandocFormat;
  to: PandocFormat;
  input: Buffer;
  /** Full standalone document (html/latex) vs fragment. Default false. */
  standalone?: boolean;
}

export interface TypstCompileResult {
  pdf: Buffer;
  warnings: string;
}
