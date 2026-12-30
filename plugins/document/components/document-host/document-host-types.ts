import type { PdfFormField, RedactRect } from '@dockflow/lib/document-types';
import type { PdfAnnotation, PdfRect } from '../../functions/pdf';

/** Signed-in user the PDF viewer gate needs. */
export interface DocumentSession {
  user: { id: string; name?: string | null; email?: string | null };
}

export interface PdfBytesResult {
  dataBase64: string;
}

/**
 * Server PDF API the viewer and tools sync through. The client
 * registers the tRPC-backed implementation; the plugin never imports
 * the client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface PdfApi {
  readFile: (input: { path: string }) => Promise<PdfBytesResult>;
  upload: (input: { name: string; dataBase64: string }) => Promise<{ path: string }>;
  annotationsList: (input: { fileKey: string }) => Promise<PdfAnnotation[]>;
  annotationsCreate: (input: {
    fileKey: string;
    page: number;
    type: 'highlight' | 'note';
    rects: PdfRect[];
    rotation: 0 | 90 | 180 | 270;
    color: string;
    text: string;
  }) => Promise<PdfAnnotation>;
  annotationsDelete: (input: { id: number }) => Promise<unknown>;
  annotationsUpdate: (input: { id: number; text: string }) => Promise<unknown>;
  toolsInspect: (input: {
    dataBase64: string;
  }) => Promise<{ pageCount: number; fields: PdfFormField[] }>;
  toolsReorder: (input: { dataBase64: string; order: number[] }) => Promise<PdfBytesResult>;
  toolsRedactCover: (input: { dataBase64: string; rects: RedactRect[] }) => Promise<PdfBytesResult>;
  toolsRedactRasterized: (input: {
    dataBase64: string;
    replacements: { page: number; pngBase64: string; width: number; height: number }[];
  }) => Promise<PdfBytesResult>;
  toolsRotate: (input: {
    dataBase64: string;
    page: number;
    deltaDegrees: number;
  }) => Promise<PdfBytesResult>;
  toolsSplit: (input: { dataBase64: string; range: string }) => Promise<PdfBytesResult>;
  toolsMerge: (input: { partsBase64: string[] }) => Promise<PdfBytesResult>;
  toolsFillForm: (input: {
    dataBase64: string;
    values: Record<string, string>;
    flatten: boolean;
  }) => Promise<PdfBytesResult>;
}

/**
 * The client shell's half of the document/PDF surfaces, registered by
 * the client before the Document panel loads
 * (store/register-document-host): session, server PDF API and the
 * document command dispatch the PDF search keybinding falls back to.
 * Every member has a signed-out/local-only default, so the viewer
 * degrades before/without registration.
 */
export interface DocumentHost {
  useSession: () => { data: DocumentSession | null | undefined };
  usePdfApi: () => PdfApi;
  runDocumentCommand: (action: 'find') => boolean;
}
