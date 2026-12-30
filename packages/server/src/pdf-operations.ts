export type { PdfFormField, RedactRect } from '@dockflow/client/lib/document-types';

export interface RasterizedPage {
  /** 1-based page to replace. */
  page: number;
  png: Uint8Array;
  /** Page size in PDF points (preserved from the original page). */
  width: number;
  height: number;
}
