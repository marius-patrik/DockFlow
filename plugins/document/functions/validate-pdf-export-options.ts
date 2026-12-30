import type { PdfExportOptions } from './backstage';

/** Returns error codes; empty means the export can run. */
export function validatePdfExportOptions(options: PdfExportOptions, pageCount: number): string[] {
  const errors: string[] = [];
  if (options.range === 'pages') {
    if (!options.pages.trim()) errors.push('pages-required');
    else if (!/^[\d,\s-]+$/.test(options.pages)) errors.push('pages-invalid');
    else {
      const numbers = options.pages.match(/\d+/g)?.map(Number) ?? [];
      if (numbers.some((n) => n < 1 || n > Math.max(1, pageCount))) {
        errors.push('pages-out-of-range');
      }
    }
  }
  return errors;
}
