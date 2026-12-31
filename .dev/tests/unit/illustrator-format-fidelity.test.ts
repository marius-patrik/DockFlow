import { describe, expect, test } from 'bun:test';
import { auditSvg } from '@dockflow/plugin-vector/functions/illustrator/audit-svg';
import { bestClipboardFormat } from '@dockflow/plugin-vector/functions/illustrator/best-clipboard-format';
import { canonicalSerialize } from '@dockflow/plugin-vector/functions/illustrator/canonical-serialize';
import { contentHash } from '@dockflow/plugin-vector/functions/illustrator/content-hash';
import { detectFormat } from '@dockflow/plugin-vector/functions/illustrator/detect-format';
import { formatEntry } from '@dockflow/plugin-vector/functions/illustrator/format-entry';
import { FORMAT_MATRIX } from '@dockflow/plugin-vector/functions/illustrator/format-fidelity';
import { legacyStatus } from '@dockflow/plugin-vector/functions/illustrator/legacy-status';
import { createDocument } from '@dockflow/plugin-vector/functions/illustrator/model';
import { placedFileMatrix } from '@dockflow/plugin-vector/functions/illustrator/placed-file-matrix';
import { roundTripDiff } from '@dockflow/plugin-vector/functions/illustrator/round-trip-diff';
import { summariseImportReport } from '@dockflow/plugin-vector/functions/illustrator/summarise-import-report';
import { exportSvg, importSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';

describe('vector formats §26', () => {
  test('matrix covers every §26 format with honest status', () => {
    const ids = FORMAT_MATRIX.map((f) => f.id);
    for (const id of [
      'ai',
      'ait',
      'eps',
      'svg',
      'svgz',
      'pdf',
      'dxf',
      'dwg',
      'png',
      'jpeg',
      'tiff',
      'psd',
      'gif',
      'bmp',
      'tga',
      'webp',
      'emf',
      'wmf',
      'cgm',
      'dcs',
      'pict',
      'fxg',
    ])
      expect(ids).toContain(id);
    expect(formatEntry('.SVG')?.id).toBe('svg');
    expect(formatEntry('jpg')?.id).toBe('jpeg');
    expect(legacyStatus('dwg')?.read).toBe('partial');
    expect(legacyStatus('dwg')?.notes).toContain('LibreDWG');
    expect(legacyStatus('svg')).toBeNull();
    expect(formatEntry('nope')).toBeNull();
  });

  test('detection: magic wins over extension', () => {
    const enc = new TextEncoder();
    expect(detectFormat(enc.encode('%PDF-1.7'), 'x.svg').format).toBe('pdf');
    expect(detectFormat(enc.encode('AC1027'), 'x.dxf').format).toBe('dwg');
    expect(detectFormat(new Uint8Array([0x89, 0x50]), 'x.png').via).toBe('magic');
    expect(detectFormat(enc.encode('junk'), 'x.eps')).toEqual(
      expect.objectContaining({ format: 'eps', via: 'extension' }),
    );
    expect(detectFormat(enc.encode('junk'), 'x.zzz').format).toBe('unknown');
  });

  test('svg audit counts constructs and names unsupported', () => {
    const audit = auditSvg(
      '<svg><style>.a{}</style><defs><linearGradient id="g"/><pattern id="p"/><mask id="m"/><symbol id="s"/></defs><path d="M0 0" style="mix-blend-mode:multiply"/><text>hi</text><use href="#s"/><foreignObject/></svg>',
    );
    expect(audit.paths).toBe(1);
    expect(audit.gradients).toBe(1);
    expect(audit.patterns).toBe(1);
    expect(audit.texts).toBe(1);
    expect(audit.symbols).toBe(2);
    expect(audit.masks).toBe(1);
    expect(audit.blendModes).toEqual(['multiply']);
    expect(audit.cssRules).toBe(1);
    expect(audit.unsupported).toContain('foreignObject');
  });

  test('canonical serialisation is deterministic and key-order independent', () => {
    expect(canonicalSerialize({ b: 1, a: [2, -0] })).toBe('{"a":[2,0],"b":1}');
    expect(contentHash({ a: 1, b: 2 })).toBe(contentHash({ b: 2, a: 1 }));
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
  });

  test('round-trip diff: identical doc scores 100, changes itemised', () => {
    const doc = createDocument('RT');
    expect(roundTripDiff(doc, structuredClone(doc)).identical).toBe(true);
    expect(roundTripDiff(doc, structuredClone(doc)).fidelityScore).toBe(100);
    const changed = structuredClone(doc);
    changed.name = 'Other';
    changed.artboards = [];
    const diff = roundTripDiff(doc, changed);
    expect(diff.identical).toBe(false);
    expect(diff.changes.join(' ')).toContain('metadata');
    expect(diff.changes.join(' ')).toContain('artboards');
    expect(diff.fidelityScore).toBeLessThan(100);
  });

  test('svg export→import round-trip keeps structure (named verification)', () => {
    const doc = createDocument('SVG RT');
    const svg = exportSvg(doc);
    const back = importSvg(svg, 'SVG RT');
    expect(back.name).toBe('SVG RT');
    expect(auditSvg(svg).unsupported).toEqual([]);
    const diff = roundTripDiff(doc, back);
    expect(diff.categories.length).toBe(16);
  });

  test('import report categorisation never drops items', () => {
    const report = summariseImportReport([
      'Font Helvetica substituted',
      'Drop shadow effect expanded',
      'Spot colour converted to CMYK',
      'Mesh approximated',
      'Something else',
    ]);
    expect(report.total).toBe(5);
    expect(report.fonts.length).toBe(1);
    expect(report.effects.length).toBe(1);
    expect(report.colours.length).toBe(1);
    expect(report.approximations.length).toBe(1);
    expect(report.other.length).toBe(1);
    expect(report.severity).toBe('lossy');
    expect(summariseImportReport([]).severity).toBe('clean');
  });

  test('clipboard + placed matrices', () => {
    expect(bestClipboardFormat('dockflow').fidelity).toBe('native');
    expect(bestClipboardFormat('vector-editor').id).toBe('svg');
    expect(bestClipboardFormat('print').id).toBe('pdf');
    expect(bestClipboardFormat('elsewhere').id).toBe('png');
    const placed = placedFileMatrix();
    expect(placed.find((p) => p.format === 'svg')?.editOriginal).toBe(true);
    expect(placed.find((p) => p.format === 'dwg')?.link).toBe(true);
    expect(placed.find((p) => p.format === 'dwg')?.notes).toContain('LibreDWG');
  });
});
