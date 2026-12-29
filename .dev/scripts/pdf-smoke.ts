/**
 * PDF smoke test: generate a minimal 2-page PDF in code, parse it with
 * pdf.js (legacy build, runs under Bun/Node without a DOM), and verify
 * page count + extracted text.
 *
 *   bun run .dev/scripts/pdf-smoke.ts
 */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/** Build a valid PDF with computed xref offsets. */
function buildPdf(pages: string[]): Uint8Array {
  const objects: string[] = [];
  const pageIds = pages.map((_, index) => 4 + index * 2);
  const contentIds = pages.map((_, index) => 5 + index * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((text, index) => {
    const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 24 Tf 72 720 Td (${escaped}) Tj ET`;
    objects[pageIds[index]!] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentIds[index]} 0 R >>`;
    objects[contentIds[index]!] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = pdf.length;
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

const expected = ['Hello Dockflow PDF', 'Second page smoke'];
const bytes = buildPdf(expected);
console.log(
  `generated PDF: ${bytes.length} bytes, magic=${new TextDecoder().decode(bytes.subarray(0, 8))}`,
);

const task = getDocument({ data: bytes.slice() });
const doc = await task.promise;
console.log(`pages: ${doc.numPages}`);
if (doc.numPages !== expected.length) {
  throw new Error(`expected ${expected.length} pages, got ${doc.numPages}`);
}
for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const text = content.items
    .map((item) => ('str' in item ? item.str : ''))
    .join(' ')
    .trim();
  console.log(
    `page ${pageNumber}: ${viewport.width}x${viewport.height} text=${JSON.stringify(text)}`,
  );
  if (text !== expected[pageNumber - 1]) {
    throw new Error(`page ${pageNumber}: expected ${JSON.stringify(expected[pageNumber - 1])}`);
  }
}
await task.destroy();
console.log('pdf-smoke: OK');
