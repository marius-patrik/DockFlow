import { describe, expect, test } from 'bun:test';
import { checkCompatibility } from '../../../packages/client/src/lib/document/check-compatibility';
import { compressedImageSize } from '../../../packages/client/src/lib/document/compressed-image-size';
import { decodeText } from '../../../packages/client/src/lib/document/decode-text';
import { detectTextEncoding } from '../../../packages/client/src/lib/document/detect-text-encoding';
import { encodeText } from '../../../packages/client/src/lib/document/encode-text';
import { fidelityOutcome } from '../../../packages/client/src/lib/document/fidelity-outcome';
import {
  DOCUMENT_FORMATS,
  FIDELITY_FEATURES,
} from '../../../packages/client/src/lib/document/file-formats';
import { formatForExtension } from '../../../packages/client/src/lib/document/format-for-extension';
import { formatMismatch } from '../../../packages/client/src/lib/document/format-mismatch';
import { planSaveAs } from '../../../packages/client/src/lib/document/plan-save-as';
import { preferredClipboardFormat } from '../../../packages/client/src/lib/document/preferred-clipboard-format';
import { readableFormats } from '../../../packages/client/src/lib/document/readable-formats';
import { scanDocumentFeatures } from '../../../packages/client/src/lib/document/scan-document-features';
import { sniffFormat } from '../../../packages/client/src/lib/document/sniff-format';

const zipWith = (marker: string) =>
  new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode(marker)]);

describe('format registry (§22)', () => {
  test('covers every Word format family exactly once', () => {
    const ids = DOCUMENT_FORMATS.map((format) => format.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [
      'docx',
      'docm',
      'dotx',
      'dotm',
      'doc',
      'odt',
      'rtf',
      'pdf',
      'html',
      'mhtml',
      'txt',
      'md',
      'tex',
      'typ',
      'xml',
      'xps',
      'wpd',
      'wps',
    ]) {
      expect(ids).toContain(id);
    }
  });

  test('legacy gaps are documented, never faked as supported', () => {
    const expectedNoteLengths = { doc: 100, mhtml: 43, xps: 39, wpd: 30, wps: 30 } as const;
    for (const id of ['doc', 'mhtml', 'xps', 'wpd', 'wps'] as const) {
      const format = DOCUMENT_FORMATS.find((f) => f.id === id);
      expect(format?.read).toBe('none');
      expect(format?.write).toBe('none');
      expect(format?.note.length).toBe(expectedNoteLengths[id]);
    }
    expect(readableFormats().map((f) => f.id)).toContain('docx');
    expect(DOCUMENT_FORMATS.find((f) => f.id === 'docm')?.write).toBe('none');
  });

  test('extension lookup is case-insensitive and alias-aware', () => {
    expect(formatForExtension('Report.DOCX')?.id).toBe('docx');
    expect(formatForExtension('page.htm')?.id).toBe('html');
    expect(formatForExtension('notes.markdown')?.id).toBe('md');
    expect(formatForExtension('no-extension')).toBeUndefined();
  });
});

describe('content sniffing', () => {
  test('magic bytes beat the file name', () => {
    expect(sniffFormat(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf');
    expect(sniffFormat(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))).toBe('doc');
    expect(sniffFormat(new TextEncoder().encode('{\\rtf1\\ansi'))).toBe('rtf');
    expect(sniffFormat(new TextEncoder().encode('<!DOCTYPE html><html>'))).toBe('html');
  });

  test('OOXML flavours split by main-part content type', () => {
    expect(sniffFormat(zipWith('application/vnd.ms-word.document.macroEnabled.12'))).toBe('docm');
    expect(sniffFormat(zipWith('application/vnd.ms-word.template.macroEnabled.12'))).toBe('dotm');
    expect(
      sniffFormat(
        zipWith('application/vnd.openxmlformats-officedocument.wordprocessingml.template'),
      ),
    ).toBe('dotx');
    expect(
      sniffFormat(
        zipWith('application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
      ),
    ).toBe('docx');
    expect(sniffFormat(zipWith('application/vnd.oasis.opendocument.text'))).toBe('odt');
    expect(sniffFormat(zipWith('FixedDocSeq.fdseq'))).toBe('xps');
    expect(sniffFormat(zipWith('random zip entry'))).toBeNull();
  });

  test('renamed macro document is flagged as a mismatch', () => {
    const bytes = zipWith('application/vnd.ms-word.document.macroEnabled.12');
    expect(formatMismatch('innocent.docx', bytes)).toEqual({
      byExtension: 'docx',
      byContent: 'docm',
    });
    expect(formatMismatch('real.docm', bytes)).toBeNull();
  });
});

describe('compatibility checker + fidelity', () => {
  test('docx drops macros and signatures, preserves the rest', () => {
    const report = checkCompatibility('docx', ['styles', 'tables', 'macros', 'signatures']);
    expect(report.writable).toBe(true);
    expect(report.requiresConfirmation).toBe(true);
    expect(report.issues.map((i) => i.feature).sort()).toEqual(['macros', 'signatures']);
    expect(report.fidelityScore).toBe(50);
  });

  test('plain text drops formatting features, score reflects it', () => {
    const report = checkCompatibility('txt', ['styles', 'tables', 'pictures']);
    expect(report.fidelityScore).toBe(0);
    expect(report.issues.every((i) => i.severity === 'loss')).toBe(true);
  });

  test('empty document scores 100 everywhere; unwritable flagged', () => {
    expect(checkCompatibility('md', []).fidelityScore).toBe(100);
    expect(checkCompatibility('doc', ['styles']).writable).toBe(false);
    expect(checkCompatibility('nope', []).writable).toBe(false);
  });

  test('every fidelity feature has an outcome for every format', () => {
    for (const format of DOCUMENT_FORMATS) {
      for (const feature of FIDELITY_FEATURES) {
        expect(['preserved', 'flattened', 'dropped']).toContain(
          fidelityOutcome(format.id, feature),
        );
      }
    }
  });

  test('duplicate present features do not double-count', () => {
    const report = checkCompatibility('docx', ['macros', 'macros']);
    expect(report.issues).toHaveLength(1);
    expect(report.fidelityScore).toBe(0);
  });
});

describe('document feature scan', () => {
  test('finds tables, pictures, fields, lists, track changes', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', content: [{ type: 'text', text: 'T' }] },
        { type: 'table', content: [] },
        { type: 'image', attrs: { src: 'x.png' } },
        { type: 'field', attrs: { instruction: 'PAGE' } },
        { type: 'bulletList', content: [{ type: 'listItem', content: [] }] },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'a', marks: [{ type: 'insertion' }] }],
        },
      ],
    };
    const features = scanDocumentFeatures(doc);
    for (const feature of [
      'styles',
      'tables',
      'pictures',
      'fields',
      'numbering',
      'trackChanges',
    ] as const) {
      expect(features).toContain(feature);
    }
    expect(scanDocumentFeatures(null)).toEqual([]);
    expect(scanDocumentFeatures({ type: 'paragraph' })).toEqual([]);
  });
});

describe('plain-text encodings', () => {
  test('UTF-16 round-trips with BOM both endians', () => {
    for (const encoding of ['utf-16le', 'utf-16be'] as const) {
      const bytes = encodeText('Žluťoučký kůň', encoding);
      expect(detectTextEncoding(bytes)).toBe(encoding);
      expect(decodeText(bytes)).toBe('Žluťoučký kůň');
    }
  });

  test('UTF-8 and Windows-1252 detection + smart punctuation', () => {
    expect(detectTextEncoding(new TextEncoder().encode('plain ascii'))).toBe('utf-8');
    const cp1252 = encodeText('“quoted” — dash €', 'windows-1252');
    expect(decodeText(cp1252, 'windows-1252')).toBe('“quoted” — dash €');
    expect(detectTextEncoding(new Uint8Array([0x93, 0x94, 0xe9]))).toBe('windows-1252');
    expect(decodeText(encodeText('č', 'windows-1252'), 'windows-1252')).toBe('?');
  });
});

describe('save-as plan, clipboard, image compression', () => {
  test('plan renames extension and blocks unwritable targets', () => {
    const plan = planSaveAs('Report.docx', 'md', ['tables', 'comments']);
    expect(plan.filename).toBe('Report.md');
    expect(plan.blockedReason).toBeNull();
    expect(plan.report.requiresConfirmation).toBe(true);
    expect(planSaveAs('Report.docx', 'doc', []).blockedReason).toContain('cannot be written');
    expect(planSaveAs('', 'docx', []).filename).toBe('Untitled.docx');
  });

  test('clipboard preference: OOXML > RTF > HTML > image > plain', () => {
    expect(preferredClipboardFormat(['text/plain', 'text/html'])).toBe('text/html');
    expect(preferredClipboardFormat(['text/html', 'text/rtf'])).toBe('text/rtf');
    expect(preferredClipboardFormat(['image/png', 'text/plain'])).toBe('image/png');
    expect(preferredClipboardFormat(['application/x-unknown'])).toBeNull();
  });

  test('image DPI compression only ever shrinks', () => {
    expect(compressedImageSize(3300, 2200, 330, 150)).toEqual({ widthPx: 1500, heightPx: 1000 });
    expect(compressedImageSize(800, 600, 96, 330)).toEqual({ widthPx: 800, heightPx: 600 });
    expect(compressedImageSize(800, 600, 0, 150)).toEqual({ widthPx: 800, heightPx: 600 });
  });
});
