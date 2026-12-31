import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { decodePDFRawStream, type PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';

/** Extract the Dockflow private editing document from an .ai/PDF, if any. */
export async function extractPrivateData(pdf: PDFDocument): Promise<VectorDocument | null> {
  for (const [, object] of pdf.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const subtype = object.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
    if (!subtype.includes('dockflow')) continue;
    try {
      const decoded = decodePDFRawStream(object).decode();
      return normalizeDocument(JSON.parse(new TextDecoder().decode(decoded)));
    } catch (error) {
      ignoreCaughtError(
        'extract private data in illustrator formats',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      return null;
    }
  }
  return null;
}
