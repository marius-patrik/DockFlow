import { BINARY_FORMATS, type PandocFormat } from './document-tools';

export function isBinaryPandocFormat(format: PandocFormat): boolean {
  return BINARY_FORMATS.has(format);
}
