import type { Eol } from '@dockflow/lib/editor-status';

export function convertEol(content: string, eol: Eol): string {
  const normalized = content.replace(/\r\n/g, '\n');
  return eol === 'CRLF' ? normalized.replace(/\n/g, '\r\n') : normalized;
}
