import type { Eol } from '@dockflow/lib/editor-status';

/** Dominant line ending; LF when the buffer has no newline yet. */
export function detectEol(content: string): Eol {
  const crlf = content.split('\r\n').length - 1;
  const lf = content.split('\n').length - 1 - crlf;
  return crlf > lf ? 'CRLF' : 'LF';
}
