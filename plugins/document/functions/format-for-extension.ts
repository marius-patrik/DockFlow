import { DOCUMENT_FORMATS, type DocumentFormat } from './file-formats';

export function formatForExtension(filename: string): DocumentFormat | undefined {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return undefined;
  const ext = filename.slice(dot + 1).toLowerCase();
  return DOCUMENT_FORMATS.find((format) => format.extensions.includes(ext));
}
