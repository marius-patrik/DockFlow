import type { FileSaveOptions } from './apply-file-save-options';

export function resolveFileSaveOptions(values: Record<string, unknown>): FileSaveOptions {
  const eol = values['files.eol'];
  return {
    trimTrailingWhitespace: values['files.trimTrailingWhitespace'] === true,
    insertFinalNewline: values['files.insertFinalNewline'] === true,
    eol: eol === 'lf' || eol === 'crlf' ? eol : 'auto',
  };
}
