import { TEXT_ENCODINGS, type TextEncoding } from './backstage';

export function normalizeTextEncoding(value: unknown): TextEncoding {
  return TEXT_ENCODINGS.includes(value as TextEncoding) ? (value as TextEncoding) : 'utf-8';
}
