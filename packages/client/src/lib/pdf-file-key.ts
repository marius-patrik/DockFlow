import type { PdfSource } from '@dockflow/plugin-document/functions/pdf';

/**
 * Annotation identity for a document: workspace path verbatim, URL hashed
 * (annotations table stores `url:<sha256>`, never the raw URL).
 */
export async function pdfFileKey(source: PdfSource): Promise<string> {
  if (source.kind === 'path') return `path:${source.path}`;
  const identity =
    source.kind === 'url' ? source.url : `upload:${source.name}:${source.data.byteLength}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `url:${hex}`;
}
