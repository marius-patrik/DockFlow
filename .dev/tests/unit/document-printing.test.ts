import { describe, expect, test } from 'bun:test';
import { bookletSides } from '../../../packages/client/src/lib/document/booklet-sides';
import { extractPrintStyles } from '../../../packages/client/src/lib/document/extract-print-styles';
import { normalizePrintSettings } from '../../../packages/client/src/lib/document/normalize-print-settings';
import { parsePageRange } from '../../../packages/client/src/lib/document/parse-page-range';
import { planPrintJob } from '../../../packages/client/src/lib/document/plan-print-job';
import { prepareDocForPrint } from '../../../packages/client/src/lib/document/prepare-doc-for-print';
import { previewModel } from '../../../packages/client/src/lib/document/preview-model';
import { printRenderManifest } from '../../../packages/client/src/lib/document/print-render-manifest';
import { printToPdfOptions } from '../../../packages/client/src/lib/document/print-to-pdf-options';
import { printWhatContent } from '../../../packages/client/src/lib/document/print-what-content';
import { printingCatalogue } from '../../../packages/client/src/lib/document/printing-catalogue';
import { scaleToPaperPercent } from '../../../packages/client/src/lib/document/scale-to-paper-percent';

const sections = [
  { startPage: 1, pageCount: 3 },
  { startPage: 4, pageCount: 5 },
];

describe('parsePageRange', () => {
  test('lists, spans, open ranges, dedupe', () => {
    expect(parsePageRange('1,3,5-8', 10).pages).toEqual([1, 3, 5, 6, 7, 8]);
    expect(parsePageRange('8-', 10).pages).toEqual([8, 9, 10]);
    expect(parsePageRange('-2', 10).pages).toEqual([1, 2]);
    expect(parsePageRange('2,2,1-3', 10).pages).toEqual([2, 1, 3]);
  });
  test('section pages and ranges', () => {
    expect(parsePageRange('p1s2', 8, sections).pages).toEqual([4]);
    expect(parsePageRange('p2s1-p2s2', 8, sections).pages).toEqual([2, 3, 4, 5]);
    expect(parsePageRange('s2', 8, sections).pages).toEqual([4, 5, 6, 7, 8]);
  });
  test('errors and clipping warnings', () => {
    const result = parsePageRange('banana,99,5-2,p9s1,p1s9', 8, sections);
    expect(result.pages).toEqual([]);
    expect(result.errors.length).toBe(3);
    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
    expect(parsePageRange('', 8).errors.length).toBe(1);
  });
});

describe('normalizePrintSettings', () => {
  test('clamps against printer capabilities', () => {
    const pdf = normalizePrintSettings({
      printerId: 'print-to-pdf',
      copies: 50,
      sourceRest: 'tray-1',
    });
    expect(pdf.copies).toBe(1);
    expect(pdf.sourceRest).toBe('auto');
    const junk = normalizePrintSettings({ copies: -3, pagesPerSheet: 3, duplex: 'sideways' });
    expect(junk.copies).toBe(1);
    expect(junk.pagesPerSheet).toBe(1);
    expect(junk.duplex).toBe('one-sided');
  });
});

describe('planPrintJob', () => {
  test('collated vs uncollated copies', () => {
    const base = { copies: 2, rangeMode: 'custom', customRange: '1-2' };
    const collated = planPrintJob({ ...base, collate: true }, { pageCount: 4 });
    expect(collated.sheets.map((s) => [s.copy, s.front.placements[0]!.page])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
    const uncollated = planPrintJob({ ...base, collate: false }, { pageCount: 4 });
    expect(uncollated.sheets.map((s) => [s.copy, s.front.placements[0]!.page])).toEqual([
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
    ]);
  });
  test('current page, odd filter, duplex pairing, sources', () => {
    const current = planPrintJob({ rangeMode: 'current' }, { pageCount: 9, currentPage: 4 });
    expect(current.selectedPages).toEqual([4]);
    const odd = planPrintJob({ pageFilter: 'odd' }, { pageCount: 6 });
    expect(odd.selectedPages).toEqual([1, 3, 5]);
    const duplex = planPrintJob(
      { duplex: 'flip-long-edge', sourceFirstPage: 'manual-feed', sourceRest: 'tray-2' },
      { pageCount: 5 },
    );
    expect(duplex.summary.sheets).toBe(3);
    expect(duplex.summary.sides).toBe(6);
    expect(duplex.sheets[0]!.front.source).toBe('manual-feed');
    expect(duplex.sheets[1]!.front.source).toBe('tray-2');
    expect(duplex.sheets[2]!.back?.placements).toEqual([]);
  });
  test('pages per sheet imposition and scale to paper', () => {
    const plan = planPrintJob({ pagesPerSheet: 4, scaleToPaper: 'a5' }, { pageCount: 9 });
    expect(plan.summary.sheets).toBe(3);
    expect(plan.sheets[0]!.front.placements).toHaveLength(4);
    expect(plan.sheets[0]!.front.placements[3]).toMatchObject({ page: 4, x: 0.5, y: 0.5 });
    expect(plan.summary.scalePercent).toBe(scaleToPaperPercent('a4', 'a5'));
    expect(scaleToPaperPercent('a4', 'a4')).toBe(100);
    expect(scaleToPaperPercent('a5', 'a4')).toBeGreaterThan(100);
  });
  test('orientation and paper overrides', () => {
    const plan = planPrintJob(
      { orientationOverride: 'landscape', paperOverride: 'us-letter' },
      { pageCount: 1 },
    );
    expect(plan.summary).toMatchObject({ paper: 'us-letter', orientation: 'landscape' });
    const manifest = printRenderManifest(plan);
    expect(manifest.pageWidthCm).toBeGreaterThan(manifest.pageHeightCm);
  });
});

describe('booklet', () => {
  test('saddle-stitch order with blank padding', () => {
    expect(bookletSides([1, 2, 3, 4, 5, 6, 7, 8])).toEqual([
      [8, 1],
      [2, 7],
      [6, 3],
      [4, 5],
    ]);
    expect(bookletSides([1, 2, 3, 4, 5])).toEqual([
      [0, 1],
      [2, 0],
      [0, 3],
      [4, 5],
    ]);
  });
  test('sheets per booklet splits signatures; duplex warning', () => {
    const plan = planPrintJob({ booklet: true, sheetsPerBooklet: 1 }, { pageCount: 8 });
    expect(plan.summary.sheets).toBe(2);
    expect(plan.warnings.some((w) => w.includes('duplex'))).toBe(true);
    expect(plan.sheets[0]!.front.placements.map((p) => p.page)).toEqual([4, 1]);
    expect(plan.sheets[0]!.back?.placements.map((p) => p.page)).toEqual([2, 3]);
    expect(plan.sheets[1]!.front.placements.map((p) => p.page)).toEqual([8, 5]);
  });
});

describe('printWhatContent', () => {
  test('all listings', () => {
    expect(
      printWhatContent('properties', { properties: { Title: 'T', Author: '' } }).lines,
    ).toEqual(['Title: T']);
    const changes = printWhatContent('tracked-changes', {
      revisions: [{ kind: 'insert', author: 'Alex', createdAt: 0, text: 'hi' }],
      comments: [{ author: 'A', body: 'note', quote: 'q', resolved: false }],
    });
    expect(changes.lines[0]).toContain('insert · Alex');
    expect(changes.lines[1]).toContain('comment · A · open');
    expect(
      printWhatContent('styles', { styles: [{ name: 'Normal', kind: 'paragraph' }] }).lines,
    ).toEqual(['Normal (paragraph)']);
    expect(
      printWhatContent('autotext', { autoText: [{ name: 'sig', text: 'Bye' }] }).lines,
    ).toEqual(['sig: Bye']);
    expect(
      printWhatContent('key-assignments', {
        keyAssignments: [{ keys: 'Ctrl+P', command: 'Print' }],
      }).lines,
    ).toEqual(['Ctrl+P — Print']);
    expect(printWhatContent('styles').lines[0]).toContain('no styles');
  });
  test('extractPrintStyles from doc', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'H' }] },
        {
          type: 'paragraph',
          attrs: { styleName: 'Quote' },
          content: [
            {
              type: 'text',
              text: 'x',
              marks: [{ type: 'bold', attrs: { characterStyle: 'Emphasis' } }],
            },
          ],
        },
      ],
    };
    expect(extractPrintStyles(doc)).toEqual(
      expect.arrayContaining([
        { name: 'Heading 2', kind: 'paragraph' },
        { name: 'Quote', kind: 'paragraph' },
        { name: 'Emphasis', kind: 'character' },
        { name: 'Normal', kind: 'paragraph' },
      ]),
    );
  });
});

describe('prepareDocForPrint', () => {
  const doc = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'visible ' },
          { type: 'text', text: 'secret', marks: [{ type: 'hiddenText' }] },
        ],
      },
    ],
  };
  test('strips hidden text unless printing it; reports markup/background', () => {
    const stripped = prepareDocForPrint(doc, { printMarkup: true });
    expect(stripped.hiddenRunsRemoved).toBe(1);
    expect(JSON.stringify(stripped.doc)).toBe(
      JSON.stringify({
        ...doc,
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'visible ', content: [] }] },
        ],
      }),
    );
    expect(stripped.includeMarkup).toBe(true);
    const kept = prepareDocForPrint(doc, { printHiddenText: true, printBackground: true });
    expect(kept.hiddenRunsRemoved).toBe(0);
    expect(JSON.stringify(kept.doc)).toContain('secret');
    expect(kept.includeBackground).toBe(true);
  });
});

describe('manifest, pdf options, preview, catalogue', () => {
  test('shared pagination manifest + pdf mapping', () => {
    const plan = planPrintJob({ duplex: 'flip-short-edge' }, { pageCount: 3 });
    const manifest = printRenderManifest(plan);
    expect(manifest.sheets).toHaveLength(2);
    expect(manifest.pageWidthCm).toBe(21);
    const pdf = printToPdfOptions({ rangeMode: 'custom', customRange: '2-3' }, { pageCount: 5 });
    expect(pdf.pages).toEqual([2, 3]);
    expect(pdf.paper).toBe('a4');
  });
  test('preview pages, zoom, ruler', () => {
    const plan = planPrintJob({ duplex: 'flip-long-edge' }, { pageCount: 3 });
    const preview = previewModel(plan, 50);
    expect(preview.pages).toHaveLength(4);
    expect(preview.pages[0]!.side).toBe('front');
    expect(preview.pages[1]!.side).toBe('back');
    expect(preview.pages[0]!.rulerTicksCm[0]).toBe(0);
    expect(preview.marginCm).toBe(2.5);
  });
  test('catalogue shape', () => {
    const catalogue = printingCatalogue();
    expect(catalogue.printers.map((p) => p.id)).toContain('print-to-pdf');
    expect(catalogue.pagesPerSheet).toEqual([1, 2, 4, 6, 8, 16]);
    expect(catalogue.printWhat).toHaveLength(6);
  });
});
