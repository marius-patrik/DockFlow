import type { PdfLinkAnnotation } from './web-depth';

const pdfEscape = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** Serialise one annotation as a PDF dictionary (for the PDF writer). */
export function pdfLinkAnnotationDict(annotation: PdfLinkAnnotation): string {
  const rect = annotation.rect.map((n) => n.toFixed(2)).join(' ');
  return `<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] /A << /S /URI /URI (${pdfEscape(annotation.url)}) >> >>`;
}
