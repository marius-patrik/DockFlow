import { DOCUMENT_FORMATS, type DocumentFormat } from './file-formats';

export function writableFormats(): DocumentFormat[] {
  return DOCUMENT_FORMATS.filter((format) => format.write !== 'none');
}
