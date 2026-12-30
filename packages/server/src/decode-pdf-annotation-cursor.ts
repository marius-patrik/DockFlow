import type { PdfAnnotationCursor } from './encode-pdf-annotation-cursor';

/**
 * Decode a `pdf.annotations.list` keyset cursor. Malformed
 * cursors fail closed with a named error — never a silent restart
 * from the first page, which would re-deliver annotations as if
 * new.
 */
export function decodePdfAnnotationCursor(value: string): PdfAnnotationCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid pagination cursor');
  }
  const cursor = parsed as Partial<PdfAnnotationCursor> | null;
  if (
    !cursor ||
    typeof cursor.page !== 'number' ||
    !Number.isInteger(cursor.page) ||
    cursor.page < 0 ||
    typeof cursor.createdAt !== 'string' ||
    Number.isNaN(Date.parse(cursor.createdAt)) ||
    typeof cursor.id !== 'number' ||
    !Number.isInteger(cursor.id) ||
    cursor.id <= 0
  ) {
    throw new Error('Invalid pagination cursor');
  }
  return { page: cursor.page, createdAt: cursor.createdAt, id: cursor.id };
}
