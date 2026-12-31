/**
 * Opaque keyset cursor for the pdf annotations list
 * (database.md §22): annotations page in
 * `(page, created_at, id)` asc — the order the list already
 * used, id breaking same-page same-instant ties. Base64url
 * JSON; no authority — the query still scopes to the caller
 * and the requested file.
 */
export interface PdfAnnotationCursor {
  /** Page sort key of the last returned annotation. */
  page: number;
  /** ISO `created_at` sort key of the last returned annotation. */
  createdAt: string;
  /** Unique tie-break id of the last returned annotation. */
  id: number;
}

export function encodePdfAnnotationCursor(cursor: PdfAnnotationCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}
