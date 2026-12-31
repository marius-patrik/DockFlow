/**
 * `files.*` save-time transforms, applied by the editor panel on every
 * save (manual and auto): trim trailing whitespace, insert a final
 * newline, and convert line endings. `eol: 'auto'` keeps the file's
 * existing convention (CRLF if the content already uses it, else LF).
 * Pure and order-fixed: trim first, then final newline, then EOL
 * conversion so inserted newlines get the target ending too.
 */
export interface FileSaveOptions {
  trimTrailingWhitespace: boolean;
  insertFinalNewline: boolean;
  eol: 'auto' | 'lf' | 'crlf';
}

export function resolveFileSaveOptions(values: Record<string, unknown>): FileSaveOptions {
  const eol = values['files.eol'];
  return {
    trimTrailingWhitespace: values['files.trimTrailingWhitespace'] === true,
    insertFinalNewline: values['files.insertFinalNewline'] === true,
    eol: eol === 'lf' || eol === 'crlf' ? eol : 'auto',
  };
}

export function applyFileSaveOptions(content: string, options: FileSaveOptions): string {
  let result = content;
  if (options.trimTrailingWhitespace) {
    result = result.replace(/[ \t]+(?=\r\n|\n|$)/g, '');
  }
  if (options.insertFinalNewline && result.length > 0 && !result.endsWith('\n')) {
    result += '\n';
  }
  const target = options.eol === 'auto' ? (result.includes('\r\n') ? 'crlf' : 'lf') : options.eol;
  const normalised = result.replace(/\r\n/g, '\n');
  return target === 'crlf' ? normalised.replace(/\n/g, '\r\n') : normalised;
}
