/**
 * Opaque keyset cursor for `pdf.annotations.list` (database.md
 * §22): the `(page, created_at, id)` ascending sort tuple of the
 * last returned annotation, base64url JSON. The list pages with
 * `WHERE (page, created_at, id) > cursor` instead of OFFSET, so a
 * concurrent annotation cannot shift a page. The cursor carries
 * no authority — the query still scopes to the caller and file.
 */
export interface PdfAnnotationCursor {
  page: number;
  createdAt: string;
  id: number;
}

export function encodePdfAnnotationCursor(cursor: PdfAnnotationCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
