import { DOCUMENT_FORMATS, type DocumentFormat } from './file-formats';

export function formatById(id: string): DocumentFormat | undefined {
  return DOCUMENT_FORMATS.find((format) => format.id === id);
}
