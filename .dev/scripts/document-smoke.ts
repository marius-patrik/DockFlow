/**
 * Document panel smoke test (no server/DB needed):
 *  1. pandoc markdown -> docx -> markdown roundtrip (server binary runner)
 *  2. pandoc markdown -> latex/html/odt/typst, docx -> html
 *  3. typst compile hello (with page-setup preamble) -> PDF bytes
 *  4. pdf-lib: generate form PDF, fill + flatten, merge, split,
 *     reorder/delete, rotate, redact cover + rasterised replacement
 *  5. WYSIWYG JSON -> Typst serializer + Typst -> JSON parser roundtrip
 *  6. convertToPdf chain (markdown -> typst -> PDF)
 *
 * Run: bun run .dev/scripts/document-smoke.ts
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { DEFAULT_PAGE_SETUP } from '../../packages/client/src/lib/document';
import {
  checkAccessibility,
  collectAltTextTargets,
  structureTree,
  validateCaptions,
} from '../../packages/client/src/lib/document/accessibility';
import { applyMathAutoCorrect } from '../../packages/client/src/lib/document/apply-math-auto-correct';
import { bookletSides } from '../../packages/client/src/lib/document/booklet-sides';
import { equationToMathMl } from '../../packages/client/src/lib/document/equation-to-math-ml';
import { equationToOmml } from '../../packages/client/src/lib/document/equation-to-omml';
import { evaluateTableFormula } from '../../packages/client/src/lib/document/evaluate-table-formula';
import { latexToEquation } from '../../packages/client/src/lib/document/latex-to-equation';
import { mathMlToEquation } from '../../packages/client/src/lib/document/math-ml-to-equation';
import { mergeCells } from '../../packages/client/src/lib/document/merge-cells';
import { normalizeGrid } from '../../packages/client/src/lib/document/normalize-grid';
import { normalizeTableProperties } from '../../packages/client/src/lib/document/normalize-table-properties';
import { ommlToEquation } from '../../packages/client/src/lib/document/omml-to-equation';
import { parsePageRange as parsePrintRange } from '../../packages/client/src/lib/document/parse-page-range';
import { planPrintJob } from '../../packages/client/src/lib/document/plan-print-job';
import { printWhatContent } from '../../packages/client/src/lib/document/print-what-content';
import { resolveTableStyle } from '../../packages/client/src/lib/document/resolve-table-style';
import { sortTable } from '../../packages/client/src/lib/document/sort-table';
import { convertToPdf } from '../../packages/server/src/convert-to-pdf';
import { extractPdfText } from '../../packages/server/src/extract-pdf-text';
import { extractedTextToTiptap } from '../../packages/server/src/extracted-text-to-tiptap';
import { fillPdfForm } from '../../packages/server/src/fill-pdf-form';
import { listPdfFormFields } from '../../packages/server/src/list-pdf-form-fields';
import { mergePdfs } from '../../packages/server/src/merge-pdfs';
import { pandocConvert } from '../../packages/server/src/pandoc-convert';
import { parsePageRange } from '../../packages/server/src/parse-page-range';
import { pdfPageCount } from '../../packages/server/src/pdf-page-count';
import { redactCover } from '../../packages/server/src/redact-cover';
import { redactRasterized } from '../../packages/server/src/redact-rasterized';
import { reorderPdfPages } from '../../packages/server/src/reorder-pdf-pages';
import { rotatePdfPage } from '../../packages/server/src/rotate-pdf-page';
import { splitPdf } from '../../packages/server/src/split-pdf';
import {
  tiptapToTypst,
  typstToTiptap,
  withTypstPreamble,
} from '../../packages/server/src/tiptap-typst';
import { toolVersions } from '../../packages/server/src/tool-versions';
import { typstCompile } from '../../packages/server/src/typst-compile';

let failures = 0;
function check(label: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}
function isPdf(bytes: Uint8Array): boolean {
  return new TextDecoder('latin1').decode(bytes.subarray(0, 5)) === '%PDF-';
}

const versions = await toolVersions();
console.log('tools:', versions);
check('pandoc binary present', versions.pandoc !== null, versions.pandoc ?? 'missing');
check('typst binary present', versions.typst !== null, versions.typst ?? 'missing');

// 1. Pandoc roundtrip -------------------------------------------------------
const markdown =
  '# Report\n\nHello **bold** and *italic*.\n\n- one\n- two\n\n| A | B |\n|---|---|\n| 1 | 2 |\n';
const docx = await pandocConvert({
  from: 'markdown',
  to: 'docx',
  input: Buffer.from(markdown),
});
check(
  'pandoc md -> docx',
  docx.length > 1000 && docx[0] === 0x50 && docx[1] === 0x4b,
  `${docx.length} bytes (zip)`,
);
const backToMd = (await pandocConvert({ from: 'docx', to: 'markdown', input: docx })).toString(
  'utf8',
);
check(
  'pandoc docx -> md roundtrip',
  backToMd.includes('Report') && backToMd.includes('bold'),
  backToMd.split('\n')[0],
);
const html = (await pandocConvert({ from: 'docx', to: 'html', input: docx })).toString('utf8');
check('pandoc docx -> html', html.includes('<h1') && html.includes('<strong>'));
for (const to of ['latex', 'typst', 'odt', 'plain'] as const) {
  const out = await pandocConvert({ from: 'markdown', to, input: Buffer.from(markdown) });
  check(`pandoc md -> ${to}`, out.length > 0, `${out.length} bytes`);
}
const latexToMd = (
  await pandocConvert({
    from: 'latex',
    to: 'markdown',
    input: Buffer.from('\\section{Hi}\nText \\textbf{bold}.\n'),
  })
).toString('utf8');
check('pandoc latex -> md', latexToMd.includes('Hi') && latexToMd.includes('bold'));

// 2. Typst compile ----------------------------------------------------------
const hello = withTypstPreamble(
  '= Hello Typst\n\nCompiled by the *smoke test* with #link("https://typst.app")[a link].\n\n- alpha\n- beta\n',
  { ...DEFAULT_PAGE_SETUP, header: 'Smoke', footer: 'Dockflow' },
);
const compiled = await typstCompile(hello);
check('typst compile hello -> PDF', isPdf(compiled.pdf), `${compiled.pdf.length} bytes`);
check('typst PDF page count', (await pdfPageCount(compiled.pdf)) === 1);
let typstError = '';
try {
  await typstCompile('#this-function-does-not-exist()');
} catch (error) {
  typstError = error instanceof Error ? error.message : String(error);
}
check('typst diagnostics surfaced', typstError.length > 0, typstError.split('\n')[0]);

const mdPdf = await convertToPdf('markdown', Buffer.from(markdown));
check('convertToPdf md -> PDF (pandoc+typst)', isPdf(mdPdf.pdf), `${mdPdf.pdf.length} bytes`);

// 3. pdf-lib operations -----------------------------------------------------
async function makePdf(pages: number, label: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pages; index += 1) {
    const page = doc.addPage([612, 792]);
    page.drawText(`${label} page ${index + 1}`, { x: 50, y: 700, size: 18, font });
  }
  return doc.save();
}
const a = await makePdf(2, 'A');
const b = await makePdf(3, 'B');
const merged = await mergePdfs([a, b]);
check('pdf-lib merge', (await pdfPageCount(merged)) === 5);
const split = await splitPdf(merged, '2-3,5');
check('pdf-lib split range', (await pdfPageCount(split)) === 3);
check('parsePageRange', JSON.stringify(parsePageRange('1,3-4', 5)) === '[1,3,4]');
const reordered = await reorderPdfPages(merged, [5, 1]);
check('pdf-lib reorder/delete', (await pdfPageCount(reordered)) === 2);
const rotated = await rotatePdfPage(a, 1, 90);
const rotatedDoc = await PDFDocument.load(rotated);
check('pdf-lib rotate', rotatedDoc.getPage(0).getRotation().angle === 90);

// Form fill
const formDoc = await PDFDocument.create();
const formPage = formDoc.addPage([612, 792]);
const form = formDoc.getForm();
const nameField = form.createTextField('full-name');
nameField.addToPage(formPage, { x: 50, y: 650, width: 220, height: 24 });
const agreeField = form.createCheckBox('agree');
agreeField.addToPage(formPage, { x: 50, y: 600, width: 18, height: 18 });
const formPdf = await formDoc.save();
const fields = await listPdfFormFields(formPdf);
check(
  'pdf-lib list form fields',
  fields.length === 2 && fields.some((f) => f.name === 'full-name' && f.type === 'text'),
  fields.map((f) => `${f.name}:${f.type}`).join(', '),
);
const filled = await fillPdfForm(formPdf, { 'full-name': 'Alex', agree: 'true' });
const filledFields = await listPdfFormFields(filled);
check(
  'pdf-lib fill form',
  filledFields.find((f) => f.name === 'full-name')?.value === 'Alex' &&
    filledFields.find((f) => f.name === 'agree')?.value === 'true',
);
const flattened = await fillPdfForm(formPdf, { 'full-name': 'Alex' }, true);
check('pdf-lib flatten form', (await listPdfFormFields(flattened)).length === 0);

// Redaction
const covered = await redactCover(a, [{ page: 1, x: 0.05, y: 0.05, w: 0.4, h: 0.05 }]);
check('pdf-lib redact cover', isPdf(covered) && (await pdfPageCount(covered)) === 2);
// 1x1 black PNG as the rasterised replacement page.
const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ),
  (char) => char.charCodeAt(0),
);
const rasterized = await redactRasterized(a, [{ page: 1, png, width: 612, height: 792 }]);
check('pdf-lib redact rasterised', isPdf(rasterized) && (await pdfPageCount(rasterized)) === 2);

// 4. Serializer roundtrip ---------------------------------------------------
const doc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title #1' }] },
    {
      type: 'paragraph',
      attrs: { textAlign: 'center' },
      content: [
        { type: 'text', text: 'Hello ' },
        { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
        { type: 'text', text: ' and ' },
        {
          type: 'text',
          text: 'link',
          marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
        },
        { type: 'text', text: ' under', marks: [{ type: 'underline' }] },
      ],
    },
    {
      type: 'taskList',
      content: [
        {
          type: 'taskItem',
          attrs: { checked: true },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'done' }] }],
        },
        {
          type: 'taskItem',
          attrs: { checked: false },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'todo' }] }],
        },
      ],
    },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableHeader',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A' }] }],
            },
            {
              type: 'tableHeader',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'B' }] }],
            },
          ],
        },
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: '1' }] }],
            },
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: '2' }] }],
            },
          ],
        },
      ],
    },
    {
      type: 'blockquote',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'quoted' }] }],
    },
    {
      type: 'codeBlock',
      attrs: { language: 'ts' },
      content: [{ type: 'text', text: 'const x = 1;' }],
    },
    { type: 'horizontalRule' },
  ],
};
const { source: typstSource, unsupported } = tiptapToTypst(doc);
console.log(`--- typst ---\n${typstSource}-------------`);
check('serializer: heading escaped', typstSource.includes('= Title \\#1'));
check(
  'serializer: bold/link/underline',
  typstSource.includes('*bold*') &&
    typstSource.includes('#link("https://example.com")[link]') &&
    typstSource.includes('#underline[under]'),
);
check('serializer: align', typstSource.includes('#align(center)'));
check(
  'serializer: tasks',
  typstSource.includes('- [x] done') && typstSource.includes('- [ ] todo'),
);
check('serializer: table', typstSource.includes('#table(columns: 2'));
check('serializer: no unsupported', unsupported.length === 0, unsupported.join(','));
const serializerPdf = await typstCompile(withTypstPreamble(typstSource, DEFAULT_PAGE_SETUP));
check('serializer output compiles', isPdf(serializerPdf.pdf));

const parsed = typstToTiptap(typstSource);
const parsedTypes = (parsed.doc.content ?? []).map((node) => node.type);
check(
  'parser roundtrip block types',
  JSON.stringify(parsedTypes) ===
    JSON.stringify([
      'heading',
      'paragraph',
      'taskList',
      'table',
      'blockquote',
      'codeBlock',
      'horizontalRule',
    ]),
  parsedTypes.join(','),
);
const roundtrip = tiptapToTypst(parsed.doc).source;
check(
  'parser -> serializer stable-ish',
  roundtrip.includes('*bold*') && roundtrip.includes('- [x] done'),
);

// 7. Server pdf.js text extraction -----------------------------------------
const extractSource = await PDFDocument.create();
const extractPage = extractSource.addPage([300, 200]);
const extractFont = await extractSource.embedFont(StandardFonts.Helvetica);
extractPage.drawText('Extraction heading', { x: 20, y: 160, font: extractFont, size: 16 });
extractPage.drawText('Body text for extraction.', { x: 20, y: 130, font: extractFont, size: 11 });
const extractedPages = await extractPdfText(await extractSource.save());
check(
  'extraction: lines recovered',
  extractedPages.length === 1 &&
    extractedPages[0]!.text.includes('Extraction heading') &&
    extractedPages[0]!.text.includes('Body text for extraction.'),
  extractedPages[0]?.text.replace(/\n/g, ' | '),
);
const extractedDoc = extractedTextToTiptap(extractedPages) as {
  content?: Array<{ type: string }>;
};
check(
  'extraction: flows into tiptap doc',
  extractedDoc.content?.some((node) => node.type === 'paragraph') === true,
);

// 8. Equations §16 ----------------------------------------------------------
check('equations: autocorrect', applyMathAutoCorrect('\\alpha -> \\infty') === 'α → ∞');
check(
  'equations: OMML round-trip',
  ommlToEquation(equationToOmml('\\frac{a}{b}')).includes('\\frac{a}{b}'),
);
check(
  'equations: MathML round-trip',
  mathMlToEquation(equationToMathMl('x^{2}')).includes('x^{2}'),
);
check('equations: LaTeX input', latexToEquation('$\\dfrac{a}{b}$') === '\\frac{a}{b}');

// 9. Accessibility §17 ------------------------------------------------------
const a11yDoc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Report' }] },
    { type: 'image', attrs: { src: 'team-photo.png' } },
  ],
};
const a11yReport = checkAccessibility(a11yDoc, {});
check(
  'accessibility: checker flags missing alt/title/language',
  ['missing-alt-text', 'missing-title', 'missing-language'].every((rule) =>
    a11yReport.issues.some((issue) => issue.rule === rule),
  ),
);
check(
  'accessibility: alt targets + structure manifest',
  collectAltTextTargets(a11yDoc).length === 1 &&
    structureTree(a11yDoc, { title: 'Report', language: 'en' }).children?.[0]?.tag === 'H1',
);
check(
  'accessibility: WebVTT captions validate',
  validateCaptions('WEBVTT\n\n00:00.000 --> 00:01.000\nHello\n').valid,
);

// 10. Printing §18 ----------------------------------------------------------
check(
  'printing: section page ranges',
  parsePrintRange('p1s2,1,5-6', 8, [
    { startPage: 1, pageCount: 3 },
    { startPage: 4, pageCount: 5 },
  ]).pages.join(',') === '4,1,5,6',
);
check(
  'printing: booklet imposition + collated plan',
  bookletSides([1, 2, 3, 4])[0]!.join(',') === '4,1' &&
    planPrintJob({ copies: 2, collate: true }, { pageCount: 2 }).summary.sheets === 4,
);
check(
  'printing: print-what styles listing',
  printWhatContent('styles', { styles: [{ name: 'Normal', kind: 'paragraph' }] }).lines[0] ===
    'Normal (paragraph)',
);

// 8. Tables §14 engine ------------------------------------------------------
{
  const tableGrid = normalizeGrid([
    ['Name', 'Qty'],
    ['Pears', '5'],
    ['Apples', '3'],
    ['Total', ''],
  ]);
  check(
    'tables: style resolves header shading',
    resolveTableStyle(normalizeTableProperties({ styleId: 'light-shading' } as never), 4, 2)[0]![0]!
      .shading === '#4472c4',
  );
  check(
    'tables: sort keeps header',
    sortTable(tableGrid.slice(0, 3), [{ column: 0, direction: 'ascending', type: 'text' }])[1]![0]!
      .text === 'Apples',
  );
  check('tables: merge cells spans', mergeCells(tableGrid, 1, 0, 1, 1)[1]![0]!.colspan === 2);
  check(
    'tables: SUM(ABOVE) formula',
    evaluateTableFormula(
      '=SUM(ABOVE)',
      tableGrid.map((row) => row.map((cell) => cell.text)),
      { row: 3, col: 1 },
    ).value === 8,
  );
}
console.log(failures === 0 ? '\nAll document smoke checks passed.' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
