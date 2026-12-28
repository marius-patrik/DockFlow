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
import { EDITOR_ENCODINGS, type EditorEncoding } from '@/lib/editor-status';
/**
 * `files.encoding` (docs/plans/vscode-settings-batch2.md): the default
 * decoding for opened files. `utf8` keeps server detection (BOM
 * sniffing, UTF-8 fallback); any other picker id forces that decoding
 * unless the encoding picker reopens explicitly. Junk resolves to
 * `utf8`.
 */
  const match = EDITOR_ENCODINGS.find((entry) => entry.id === value);
  return match?.id ?? 'utf8';
