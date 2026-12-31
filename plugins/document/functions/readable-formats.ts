import { DOCUMENT_FORMATS, type DocumentFormat } from './file-formats';

export function readableFormats(): DocumentFormat[] {
  return DOCUMENT_FORMATS.filter((format) => format.read !== 'none');
}
