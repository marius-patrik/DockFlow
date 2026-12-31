import type { ExportFormatRow } from '../model';
import { formatExtension } from './format-extension';
import { sanitizeFilename } from './sanitize-filename';

/**
 * Naming templates with tokens: {artboard} {asset} {name} {scale}
 * {format} {width} {height} {date}. Unknown tokens stay literal.
 */
export function exportFilename(
  template: string,
  tokens: Record<string, string | number>,
  row: ExportFormatRow,
): string {
  const name = template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in tokens ? String(tokens[key]) : match,
  );
  return `${sanitizeFilename(name)}${row.suffix}.${formatExtension(row.format)}`;
}
