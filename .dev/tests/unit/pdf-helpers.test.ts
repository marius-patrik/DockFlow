import { describe, expect, test } from 'bun:test';
import { fetchRemotePdf, handlePdfRequest, pdfRouter } from '../../../packages/server/src/pdf';
import { annotationToClient } from '../../../packages/server/src/pdf/annotation-to-client';
import { assertPdfMagic } from '../../../packages/server/src/pdf/assert-pdf-magic';
import { pdfResponse } from '../../../packages/server/src/pdf/pdf-response';

describe('pdf helpers', () => {
  test('router procedure names and order are unchanged', () => {
    expect(Object.keys(pdfRouter._def.procedures)).toEqual([
      'annotations.list',
      'annotations.create',
      'annotations.update',
      'annotations.delete',
      'readFile',
      'upload',
    ]);
  });

  test('assertPdfMagic accepts the header after leading junk and rejects others', () => {
    expect(() => assertPdfMagic(new TextEncoder().encode('junk\n%PDF-1.7\nrest'))).not.toThrow();
    expect(() => assertPdfMagic(new TextEncoder().encode('not a pdf'))).toThrow('Not a PDF file');
  });

  test('annotationToClient serialises dates and keeps fields', () => {
    const createdAt = new Date('2026-12-27T10:00:00.000Z');
    const client = annotationToClient({
      id: 7,
      uuidId: null,
      userId: 'user-1',
      workspaceId: '00000000-0000-7000-8000-000000000001',
      nodeId: '00000000-0000-7000-8000-000000000002',
      fileKey: 'doc.pdf',
      page: 3,
      type: 'highlight',
      rects: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.05 }],
      rotation: 90,
      schemaVersion: 1,
      color: 'yellow',
      text: 'note',
      createdAt,
      updatedAt: createdAt,
    });
    expect(client).toEqual({
      id: 7,
      fileKey: 'doc.pdf',
      page: 3,
      type: 'highlight',
      rects: [{ x: 0.1, y: 0.2, w: 0.3, h: 0.05 }],
      rotation: 90,
      color: 'yellow',
      text: 'note',
      createdAt: '2026-12-27T10:00:00.000Z',
      updatedAt: '2026-12-27T10:00:00.000Z',
    });
  });

  test('pdfResponse serves full bodies and byte ranges', async () => {
    const bytes = Buffer.from('%PDF-0123456789');
    const full = pdfResponse(bytes, new Request('http://localhost/api/pdf/file'), 'a"b.pdf');
    expect(full.status).toBe(200);
    expect(full.headers.get('content-length')).toBe(String(bytes.length));
    expect(full.headers.get('content-disposition')).toBe('inline; filename="ab.pdf"');

    const ranged = pdfResponse(
      bytes,
      new Request('http://localhost/api/pdf/file', { headers: { range: 'bytes=5-8' } }),
      'a.pdf',
    );
    expect(ranged.status).toBe(206);
    expect(ranged.headers.get('content-range')).toBe(`bytes 5-8/${bytes.length}`);
    expect(await ranged.text()).toBe('0123');

    const suffix = pdfResponse(
      bytes,
      new Request('http://localhost/api/pdf/file', { headers: { range: 'bytes=-4' } }),
      'a.pdf',
    );
    expect(await suffix.text()).toBe('6789');

    const unsatisfiable = pdfResponse(
      bytes,
      new Request('http://localhost/api/pdf/file', { headers: { range: 'bytes=999-' } }),
      'a.pdf',
    );
    expect(unsatisfiable.status).toBe(416);
  });

  test('fetchRemotePdf refuses invalid and credentialed URLs before any fetch', async () => {
    await expect(fetchRemotePdf('not a url')).rejects.toThrow('Invalid URL');
    await expect(fetchRemotePdf('https://user:pass@example.com/a.pdf')).rejects.toThrow(
      'embedded credentials',
    );
  });

  test('handlePdfRequest falls through for other paths and rejects non-GET', async () => {
    expect(await handlePdfRequest(new Request('http://localhost/api/other'))).toBeNull();
    const post = await handlePdfRequest(
      new Request('http://localhost/api/pdf/file', { method: 'POST' }),
    );
    expect(post?.status).toBe(405);
  });
});
