import type { EditorEncoding } from '@/lib/editor-status';

const ENCODINGS: readonly string[] = [
  'utf8',
  'utf8bom',
  'utf16le',
  'utf16be',
  'windows1250',
  'windows1252',
  'iso88591',
  'iso88592',
];

/** `files.encoding`: junk resolves to utf8 (BOM/strict detection). */
export function resolveFilesEncoding(value: unknown): EditorEncoding {
  return typeof value === 'string' && ENCODINGS.includes(value)
    ? (value as EditorEncoding)
    : 'utf8';
}
