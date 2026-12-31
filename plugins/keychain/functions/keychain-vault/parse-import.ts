import type { ImportedItem } from './imported-item';
import { parseBitwardenJson } from './parse-bitwarden-json';
import { parseCsvImport } from './parse-csv-import';

/** Detect format by content/extension and parse an import file. */
export function parseImport(text: string, filename = ''): ImportedItem[] {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || filename.toLowerCase().endsWith('.json')) {
    return parseBitwardenJson(trimmed);
  }
  return parseCsvImport(text);
}
