import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { type PdfOutlineItem, type RawOutline } from '@dockflow/plugin-document/functions/pdf-engine';

async function resolveDestPage(
  doc: PDFDocumentProxy,
  dest: RawOutline['dest'],
): Promise<number | null> {
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!explicit || explicit.length === 0) return null;
    const ref = explicit[0] as { num?: number; gen?: number } | number;
    if (typeof ref === 'number') return ref + 1;
    if (ref && typeof ref.num === 'number') {
      return (await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0])) + 1;
    }
    return null;
  } catch (error) {
    ignoreCaughtError(
      'resolve pdf destination',
      error,
      'an unresolvable destination reads as none',
    );
    return null;
  }
}

export async function loadOutline(doc: PDFDocumentProxy): Promise<PdfOutlineItem[]> {
  let raw: RawOutline[];
  try {
    raw = (await doc.getOutline()) ?? [];
  } catch (error) {
    ignoreCaughtError('load pdf outline', error, 'an unreadable outline reads as empty');
    return [];
  }
  const convert = async (items: RawOutline[]): Promise<PdfOutlineItem[]> =>
    Promise.all(
      items.map(async (item) => ({
        title: item.title,
        page: await resolveDestPage(doc, item.dest),
        url: item.url ?? null,
        items: await convert((item.items ?? []) as RawOutline[]),
      })),
    );
  return convert(raw);
}
