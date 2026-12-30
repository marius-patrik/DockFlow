import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
=======
import { normalizePrintSettings } from '@dockflow/plugin-document/functions/normalize-print-settings';
>>>>>>> origin/agent/fix-final-devtools
import { deletePrintPreset } from '@dockflow/plugin-vector/functions/illustrator/delete-print-preset';
import { exportPrintPresets } from '@dockflow/plugin-vector/functions/illustrator/export-print-presets';
import { flattenerDecision } from '@dockflow/plugin-vector/functions/illustrator/flattener-decision';
import { flattenerRegions } from '@dockflow/plugin-vector/functions/illustrator/flattener-regions';
import { importPrintPresets } from '@dockflow/plugin-vector/functions/illustrator/import-print-presets';
import {
  createDocument,
  fillItem,
  solidPaint,
  strokeItem,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { normalizePrintPresets } from '@dockflow/plugin-vector/functions/illustrator/normalize-print-presets';
<<<<<<< HEAD
import { normalizePrintSettings } from '@dockflow/plugin-vector/functions/illustrator/normalize-print-settings';
=======
>>>>>>> origin/agent/fix-final-devtools
import {
  defaultPrintSettings,
  linkInventory,
  packageReport,
  placementOrigin,
  planPrintPages,
  preflight,
} from '@dockflow/plugin-vector/functions/illustrator/prepress';
import { printSummary } from '@dockflow/plugin-vector/functions/illustrator/print-summary';
import { MEDIA_PRESETS } from '@dockflow/plugin-vector/functions/illustrator/print-system';
import { readAttributes } from '@dockflow/plugin-vector/functions/illustrator/read-attributes';
import { screeningTable } from '@dockflow/plugin-vector/functions/illustrator/screening-table';
import { separationsReport } from '@dockflow/plugin-vector/functions/illustrator/separations-report';
import { setAttributes } from '@dockflow/plugin-vector/functions/illustrator/set-attributes';
import { upsertPrintPreset } from '@dockflow/plugin-vector/functions/illustrator/upsert-print-preset';

function fixture(): VectorDocument {
  const doc = createDocument('Print fixture');
  doc.colorMode = 'cmyk';
  doc.swatches.push({
    id: 'spot-1',
    name: 'Brand Red',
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
          strokeItem(solidPaint('#000000'), 2),
          { ...fillItem({ type: 'solid', color: '#da291c', swatchId: 'spot-1' }) },
        ],
        opacity: 0.8,
      },
      visible: true,
      locked: false,
      hyperlink: 'https://example.com/box',
    },
    {
      kind: 'image',
      id: 'hero',
      name: 'Hero',
      x: 0,
      y: 300,
      width: 288,
      height: 288,
      linkPath: 'assets/hero.png',
      embedded: false,
      naturalWidth: 288,
      naturalHeight: 288,
      colorSpace: 'RGB',
      format: 'png',
      linkStatus: 'missing',
      appearance: { items: [fillItem(solidPaint('#888888'))], opacity: 1 },
      visible: true,
      locked: false,
    },
    {
      kind: 'image',
      id: 'logo',
      name: 'Logo',
      x: 400,
      y: 300,
      width: 72,
      height: 72,
      embedded: true,
      naturalWidth: 600,
      naturalHeight: 600,
      colorSpace: 'CMYK',
      format: 'tiff',
      appearance: { items: [fillItem(solidPaint('#888888'))], opacity: 1 },
      visible: true,
      locked: false,
    },
  ];
  return doc;
}

describe('illustrator print system (slice 35)', () => {
  test('normalizePrintSettings is junk-tolerant and clamps', () => {
    const settings = normalizePrintSettings({
      copies: 5000,
      mediaWidth: 'wide',
      placement: 'nowhere',
      tileMode: 'imageable',
      screening: { frequencyLpi: 9999, spotFunction: 'diamond', bogus: 1 },
      extra: true,
    });
    expect(settings.copies).toBe(999);
    expect(settings.mediaWidth).toBe(595);
    expect(settings.placement).toBe('center');
    expect(settings.tileMode).toBe('imageable');
    expect(settings.screening.frequencyLpi).toBe(600);
    expect(settings.screening.spotFunction).toBe('diamond');
    expect(normalizePrintSettings(null).placement).toBe('center');
    expect(normalizePrintSettings(undefined).screening.mode).toBe('in-rip');
  });

  test('media presets and 9-point placement geometry', () => {
    expect(MEDIA_PRESETS.find((m) => m.id === 'a4')).toEqual({
      id: 'a4',
      label: 'A4',
      width: 595,
      height: 842,
    });
    const media = { width: 600, height: 800 };
    const art = { width: 200, height: 200 };
    expect(placementOrigin(media, art, 'top-left')).toEqual({ x: 0, y: 600 });
    expect(placementOrigin(media, art, 'center')).toEqual({ x: 200, y: 300 });
    expect(placementOrigin(media, art, 'bottom-right', 10, -5)).toEqual({ x: 410, y: -5 });
    const plan = planPrintPages(fixture(), {
      ...defaultPrintSettings(),
      placement: 'top-left',
      placementOffsetX: 12,
    });
    expect(plan[0]!.placement.x).toBe(12);
    expect(plan[0]!.placement.y).toBeGreaterThan(0);
  });

  test('tile imageable vs full page geometry', () => {
    const doc = fixture();
    const full = planPrintPages(doc, {
      ...defaultPrintSettings(),
      scaleMode: 'tile',
      tileMode: 'full',
      mediaWidth: 300,
      mediaHeight: 300,
      tileOverlap: 0,
    });
    const imageable = planPrintPages(doc, {
      ...defaultPrintSettings(),
      scaleMode: 'tile',
      tileMode: 'imageable',
      imageableMargin: 36,
      mediaWidth: 300,
      mediaHeight: 300,
      tileOverlap: 0,
    });
    expect(full[0]!.placement).toEqual({ x: 0, y: 0 });
    expect(full[0]!.source.width).toBe(300);
    expect(imageable[0]!.placement).toEqual({ x: 36, y: 36 });
    expect(imageable[0]!.source.width).toBe(228);
    expect(imageable.length).toBeGreaterThan(full.length);
  });

  test('screening table angles and convert-spot separations report', () => {
    const doc = fixture();
    const table = screeningTable(doc, {
      ...defaultPrintSettings(),
      screening: { ...defaultPrintSettings().screening, angleOffset: 7.5 },
    });
    expect(table.find((r) => r.plate === 'Black')?.angle).toBe(52.5);
    expect(table.find((r) => r.plate === 'Brand Red')?.kind).toBe('spot');
    const converted = separationsReport(doc, {
      ...defaultPrintSettings(),
      convertSpotToProcess: true,
      emulsion: 'down',
      polarity: 'negative',
    });
    expect(converted.spotNames).toEqual([]);
    expect(converted.plates.some((p) => p.kind === 'spot')).toBe(false);
    expect(converted.mirrored).toBe(true);
    expect(converted.negative).toBe(true);
    expect(converted.notes.join(' ')).toContain('converted to process');
  });

  test('flattener regions and decision honour preset + output', () => {
    const doc = fixture();
    const regions = flattenerRegions(doc);
    expect(regions.map((r) => r.nodeId)).toContain('box');
    expect(regions[0]!.reasons).toContain('object opacity');
    expect(regions[0]!.fitZoom).toBeGreaterThan(0);
    const composite = flattenerDecision(doc, defaultPrintSettings());
    expect(composite.flatten).toBe(false);
    expect(composite.rasterPpi).toBe(300);
    const separationsOut = flattenerDecision(doc, {
      ...defaultPrintSettings(),
      output: 'separations',
      flattener: 'low',
    });
    expect(separationsOut.flatten).toBe(true);
    expect(separationsOut.rasterPpi).toBe(72);
  });

  test('print presets CRUD + export/import round-trip with junk', () => {
    let presets = upsertPrintPreset([], 'Press A4', {
      ...defaultPrintSettings(),
      copies: 3,
    });
    presets = upsertPrintPreset(presets, 'press a4', {
      ...defaultPrintSettings(),
      copies: 5,
    });
    expect(presets).toHaveLength(1);
    expect(presets[0]!.settings.copies).toBe(5);
    const roundTrip = importPrintPresets(exportPrintPresets(presets));
    expect(roundTrip[0]!.name).toBe('press a4');
    expect(roundTrip[0]!.settings.copies).toBe(5);
    expect(importPrintPresets('not json')).toEqual([]);
    expect(
      normalizePrintPresets([{ name: '' }, 'junk', { name: 'Ok', settings: 42 }]),
    ).toHaveLength(1);
    expect(deletePrintPreset(presets, 'PRESS A4')).toEqual([]);
  });

  test('preflight link warnings, summary and package link report', () => {
    const doc = fixture();
    const links = linkInventory(doc);
    expect(links).toHaveLength(2);
    expect(links[0]!.effectivePpi).toBe(72);
    expect(links[1]!.status).toBe('embedded');
    const flight = preflight(doc);
    const codes = flight.issues.map((i) => i.code);
    expect(codes).toContain('missing-link');
    expect(codes).toContain('low-res-image');
    expect(flight.summary.links).toBe(2);
    const summary = printSummary(doc, defaultPrintSettings());
    expect(summary.pages).toBe(1);
    expect(summary.ok).toBe(false);
    const pkg = packageReport(doc);
    expect(pkg.links).toHaveLength(2);
    expect(pkg.files).toContain('links/link-report.txt');
    expect(pkg.files).toContain('links/hero.png.txt');
    expect(pkg.report).toContain('assets/hero.png');
    expect(pkg.report).toContain('assets/hero.png');
    expect(pkg.report.split('\n').filter((l) => l.includes('document model'))).toEqual([]);
  });

  test('attributes read/write round-trip', () => {
    const doc = fixture();
    const before = readAttributes(doc, 'box');
    expect(before?.hyperlink).toBe('https://example.com/box');
    expect(before?.imageMap).toBe(true);
    expect(before?.items.every((i) => !i.overprint)).toBe(true);
    const next = setAttributes(doc, 'box', {
      overprint: true,
      knockout: true,
      knockoutGroup: true,
      hyperlink: 'https://example.com/new',
    });
    const after = readAttributes(next, 'box');
    expect(after?.items.every((i) => i.overprint)).toBe(true);
    expect(after?.knockout).toBe(true);
    expect(after?.knockoutGroup).toBe(true);
    expect(after?.hyperlink).toBe('https://example.com/new');
    expect(readAttributes(doc, 'missing')).toBeNull();
    expect(setAttributes(doc, 'missing', { overprint: true })).toBe(doc);
  });
});
