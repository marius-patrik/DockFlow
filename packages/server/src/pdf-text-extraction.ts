export type { ExtractedPdfPage } from '@dockflow/client/lib/document-types';

export interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}
