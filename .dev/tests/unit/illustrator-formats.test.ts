import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
import { exportDxf } from '@dockflow/plugin-vector/functions/illustrator/export-dxf';
import { exportEps } from '@dockflow/plugin-vector/functions/illustrator/export-eps';
import { importDxf } from '@dockflow/plugin-vector/functions/illustrator/import-dxf';
=======
import { importDxf } from '@dockflow/plugin-pcb/functions/import-dxf';
import { exportDxf } from '@dockflow/plugin-vector/functions/illustrator/export-dxf';
import { exportEps } from '@dockflow/plugin-vector/functions/illustrator/export-eps';
>>>>>>> origin/agent/fix-final-devtools
import { importEps } from '@dockflow/plugin-vector/functions/illustrator/import-eps';
import {
  createDocument,
  fillItem,
  normalizeDocument,
  solidPaint,
  strokeItem,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import {
  buildXmp,
  convertColorMode,
  defaultPrintSettings,
  detectVectorFormat,
  packageReport,
  parsePrintRange,
  parseXmp,
  planPrintPages,
  preflight,
  printerMarks,
  separations,
} from '@dockflow/plugin-vector/functions/illustrator/prepress';

function fixture() {
  const doc = createDocument('Fixture');
  doc.colorMode = 'cmyk';
  doc.bleed = { top: 9, right: 9, bottom: 9, left: 9 };
  doc.metadata = {
    ...doc.metadata,
    title: 'Hello & <World>',
    author: 'Alex',
    keywords: ['vector', 'print'],
    copyrightStatus: 'copyrighted',
    copyrightNotice: '© Alex',
  };
  doc.swatches.push({
    id: 'spot-1',
    name: 'PANTONE-like Red',
    color: '#da291c',
    kind: 'spot',
    global: true,
  });
  doc.nodes = [
    {
      kind: 'shape',
      id: 'box',
      name: 'Box',
      shape: 'rect',
      x: 100,
      y: 100,
      width: 200,
      height: 150,
      appearance: {
        items: [
          strokeItem(solidPaint('#000000'), 0.1),
          {
            ...fillItem({ type: 'solid', color: '#da291c', swatchId: 'spot-1' }),
            overprint: true,
          },
        ],
        opacity: 1,
      },
      visible: true,
      locked: false,
    },
    {
      kind: 'text',
      id: 'label',
      name: 'Label',
      text: 'Hi (there)',
      x: 120,
      y: 300,
      fontSize: 24,
      appearance: { items: [fillItem(solidPaint('#0000ff'))], opacity: 1 },
      visible: true,
      locked: false,
    },
  ];
  return doc;
}

describe('illustrator formats + prepress (slice 7)', () => {
  test('format detection by content', () => {
    expect(detectVectorFormat('%PDF-1.7 blah').format).toBe('pdf');
    expect(detectVectorFormat('%PDF-1.5 Adobe Illustrator').format).toBe('ai');
    expect(detectVectorFormat('%!PS-Adobe-3.0 EPSF-3.0').format).toBe('eps');
    expect(detectVectorFormat('<svg></svg>').format).toBe('svg');
    expect(detectVectorFormat(new Uint8Array([0x1f, 0x8b, 0])).format).toBe('svgz');
    expect(detectVectorFormat('AC1027xxxx').format).toBe('dwg');
    expect(detectVectorFormat('???', 'art.dxf').format).toBe('dxf');
  });

  test('separations include process + spot plates with ink readout', () => {
    const sep = separations(fixture());
    expect(sep.plates.map((p) => p.name)).toContain('Cyan');
    expect(sep.spotNames).toEqual(['PANTONE-like Red']);
    expect(sep.plates.find((p) => p.kind === 'spot')?.objects).toBe(1);
    expect(sep.totalInkMax).toBeGreaterThan(0);
  });

  test('preflight flags hairlines, missing fonts, spot usage', () => {
    const result = preflight(fixture(), { availableFonts: ['Comic Sans'] });
    const codes = result.issues.map((i) => i.code);
    expect(codes).toContain('hairline');
    expect(codes).toContain('missing-font');
    expect(codes).toContain('spot-colours');
    expect(result.ok).toBe(false);
  });

  test('print range, tiling and marks geometry', () => {
    expect(parsePrintRange('1, 3-4', 5)).toEqual([0, 2, 3]);
    expect(parsePrintRange('all', 3)).toEqual([0, 1, 2]);
    const doc = fixture();
    const tiled = planPrintPages(doc, {
      ...defaultPrintSettings(),
      scaleMode: 'tile',
      mediaWidth: 300,
      mediaHeight: 300,
    });
    expect(tiled.length).toBeGreaterThan(1);
    expect(tiled[0]!.tile?.columns).toBeGreaterThan(1);
    const marks = printerMarks(
      { width: 200, height: 100 },
      {
        marks: { trim: true, registration: true, colorBars: true, pageInfo: true },
        markOffset: 18,
      },
      'page 1',
    );
    expect(marks.map((m) => m.kind)).toEqual(['trim', 'registration', 'color-bar', 'page-info']);
    expect(marks[0]!.segments.length).toBe(8);
  });

  test('colour mode conversion reports gamut shifts', () => {
    const doc = fixture();
    doc.colorMode = 'rgb';
    doc.swatches = [{ id: 's', name: 'Neon', color: '#00ff88', kind: 'process', global: false }];
    const converted = convertColorMode(doc, 'cmyk');
    expect(converted.document.colorMode).toBe('cmyk');
    expect(converted.shifts.length).toBe(1);
  });

  test('XMP round-trip', () => {
    const parsed = parseXmp(buildXmp(fixture()));
    expect(parsed.title).toBe('Hello & <World>');
    expect(parsed.author).toBe('Alex');
    expect(parsed.keywords).toEqual(['vector', 'print']);
    expect(parsed.copyrightStatus).toBe('copyrighted');
  });

  test('EPS export/import round-trip keeps objects + CMYK mode', () => {
    const eps = exportEps(fixture(), {
      marks: { trim: true, registration: false, colorBars: false, pageInfo: false },
    });
    expect(eps).toContain('%%BoundingBox');
    expect(eps).toContain('setcmykcolor');
    expect(eps).toContain('%%DocumentCustomColors');
    const back = importEps(eps);
    expect(back.document.nodes.length).toBeGreaterThanOrEqual(2);
    expect(back.document.colorMode).toBe('cmyk');
    expect(back.report.conversions.length).toBeGreaterThan(0);
  });

  test('DXF export/import round-trip', () => {
    const dxf = exportDxf(fixture());
    expect(dxf).toContain('LWPOLYLINE');
    expect(dxf).toContain('TEXT');
    const back = importDxf(dxf);
    expect(back.report.objects).toBe(2);
  });

  test('preflight + package report placed-image links (slice 35)', () => {
    const doc = fixture();
    doc.nodes.push({
      kind: 'image',
      id: 'placed',
      name: 'Placed',
      x: 0,
      y: 400,
      width: 288,
      height: 288,
      linkPath: 'assets/placed.jpg',
      embedded: false,
      naturalWidth: 144,
      naturalHeight: 144,
      colorSpace: 'RGB',
      format: 'jpeg',
      linkStatus: 'modified',
      appearance: { items: [fillItem(solidPaint('#888888'))], opacity: 1 },
      visible: true,
      locked: false,
    });
    const codes = preflight(doc).issues.map((i) => i.code);
    expect(codes).toContain('modified-link');
    expect(codes).toContain('low-res-image');
    const pkg = packageReport(doc);
    expect(pkg.links).toHaveLength(1);
    expect(pkg.files).toContain('links/placed.jpg.txt');
    expect(pkg.report).toContain('36 ppi effective');
  });

  test('document setup fields survive normalize', () => {
    const doc = normalizeDocument(JSON.parse(JSON.stringify(fixture())));
    expect(doc.colorMode).toBe('cmyk');
    expect(doc.bleed.top).toBe(9);
    expect(doc.metadata.title).toBe('Hello & <World>');
    const legacy = normalizeDocument({ name: 'Old', nodes: [] });
    expect(legacy.colorMode).toBe('rgb');
    expect(legacy.bleed.top).toBe(0);
  });
});
