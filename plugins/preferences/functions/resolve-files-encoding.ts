import { EDITOR_ENCODINGS, type EditorEncoding } from '@dockflow/lib/editor-status';

/**
 * `files.encoding` (.agents/requirements/vscode-settings-batch2.md): the default
 * decoding for opened files. `utf8` keeps server detection (BOM
 * sniffing, UTF-8 fallback); any other picker id forces that decoding
 * unless the encoding picker reopens explicitly. Junk resolves to
 * `utf8`.
 */
export function resolveFilesEncoding(value: unknown): EditorEncoding {
  const match = EDITOR_ENCODINGS.find((entry) => entry.id === value);
  return match?.id ?? 'utf8';
}
