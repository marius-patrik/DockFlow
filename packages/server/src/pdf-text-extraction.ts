import { type ExtractedPdfPage } from '@dockflow/client/lib/document-types';
export type { ExtractedPdfPage } from '@dockflow/client/lib/document-types';

export type { ExtractedPdfPage };

/**
 * Server-side PDF text extraction (pdf.js legacy build under Bun),
 * behind `document.pdf.extractText`
 * (.agents/requirements/server-processing-phase-1.md). Page rendering and search
 * highlighting stay client-side in packages/client/src/lib/pdf-engine.ts.
 */

export interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}
