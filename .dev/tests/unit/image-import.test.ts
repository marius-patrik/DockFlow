import { describe, expect, test } from 'bun:test';
import {
  classifyBytes,
  classifyDrop,
  clipboardProfileDecision,
  IMPORT_SOURCES,
  importSummary,
  loadStackPlan,
  placeTransform,
  rasterisePlan,
  scannerStatus,
  searchImportSources,
} from '@dockflow/plugin-image/functions/image-import';
import sharp from 'sharp';
import { createDocument } from '../../../packages/server/src/image-core';
import {
  decodeImportSource,
  importFromUrl,
  loadFilesIntoStack,
  placeIntoDocument,
  replacePlacedContents,
  verifyImportWorkflows,
} from '../../../packages/server/src/image-import';

const solid = (w: number, h: number, r: number, g: number, b: number) =>
  sharp({ create: { width: w, height: h, channels: 4, background: { r, g, b, alpha: 1 } } })
    .png()
    .toBuffer();

describe('image import catalogue (§38)', () => {
  test('sources cover the §38 surface with honest status entries', () => {
    const ids = IMPORT_SOURCES.map((s) => s.id);
    for (const id of [
      'os-drag-drop',
      'explorer-panel',
      'browser-panel',
      'clipboard',
      'url',
      'place-embedded',
      'place-linked',
      'load-stack',
      'video-frames',
      'scanner-camera',
      'pdf-placement',
      'eps-placement',
      'svg-placement',
      'illustrator-paste',
      'screenshot-paste',
    ])
      expect(ids).toContain(id);
    const summary = importSummary();
    expect(summary.sources).toBe(15);
    expect(summary.status).toBeGreaterThanOrEqual(3);
    expect(searchImportSources('scanner').some((s) => s.id === 'scanner-camera')).toBe(true);
    expect(searchImportSources('place linked').some((s) => s.id === 'place-linked')).toBe(true);
  });

  test('drop classification: place/open/status/reject, magic bytes win', async () => {
    const decisions = classifyDrop(['a.png', 'b.heic', 'c.xyz', 'd.eps'], 'canvas');
    expect(decisions.map((d) => d.action)).toEqual(['place', 'place', 'reject', 'status']);
    expect(classifyDrop(['a.png'], 'document')[0]!.action).toBe('open');
    const png = await solid(4, 4, 255, 0, 0);
    expect(classifyBytes('lying.jpg', png).format).toBe('png');
    expect(classifyBytes('x.eps', Buffer.from('%!PS-Adobe-3.0')).action).toBe('status');
  });

  test('place transform: fit shrink, no upscale, scale/anchor/rotation', () => {
    expect(placeTransform({ width: 400, height: 200 }, { width: 100, height: 100 })).toEqual({
      x: 0,
      y: 25,
      width: 100,
      height: 50,
      scale: 0.25,
      rotation: 0,
    });
    const small = placeTransform({ width: 10, height: 10 }, { width: 100, height: 100 });
    expect(small.width).toBe(10);
    const scaled = placeTransform(
      { width: 10, height: 20 },
      { width: 100, height: 100 },
      { scalePercent: 200, anchor: 'top-left', x: 5, y: 6, rotation: 370 },
    );
    expect(scaled).toMatchObject({ x: 5, y: 6, width: 20, height: 40, rotation: 10 });
    expect(() => placeTransform({ width: 0, height: 1 }, { width: 1, height: 1 })).toThrow();
  });

  test('rasterise plans: pdf/svg sizing, eps status, clamps', () => {
    const pdf = rasterisePlan('pdf', { dpi: 150, page: 2 }, { width: 612, height: 792 });
    expect(pdf.output).toEqual({ width: 1275, height: 1650 });
    expect(pdf.page).toBe(2);
    const svg = rasterisePlan('svg', { dpi: 192 }, { width: 100, height: 50 });
    expect(svg.output).toEqual({ width: 200, height: 100 });
    expect(rasterisePlan('eps').status).toBe('status');
    expect(rasterisePlan('pdf', { dpi: 99999 }).dpi).toBe(2400);
  });

  test('clipboard profile decision matrix', () => {
    expect(clipboardProfileDecision('ask', null).action).toBe('assume-working');
    expect(clipboardProfileDecision('ask', 'sRGB').action).toBe('assume-working');
    expect(clipboardProfileDecision('ask', 'Adobe RGB (1998)').action).toBe('needs-dialog');
    expect(clipboardProfileDecision('convert', 'Adobe RGB (1998)').action).toBe('convert');
    expect(clipboardProfileDecision('discard', 'Adobe RGB (1998)').action).toBe('discard');
  });

  test('load stack plan sizing, centring, naming', () => {
    const plan = loadStackPlan([
      { name: 'wide.png', width: 80, height: 40 },
      { name: 'tall.jpg', width: 40, height: 90 },
    ]);
    expect(plan.canvas).toEqual({ width: 80, height: 90 });
    expect(plan.layers[0]).toMatchObject({ name: 'wide', smart: true });
    expect(plan.layers[1]!.rect.x).toBe(20);
    expect(() => loadStackPlan([])).toThrow();
  });

  test('scanner status is honest with alternatives', () => {
    const status = scannerStatus();
    expect(status.status).toBe('status');
    expect(status.alternatives).toContain('clipboard');
  });
});

describe('image import engine (§38)', () => {
  test('place embedded/linked, replace contents, stack', async () => {
    const doc = await createDocument('t', 100, 100, { background: 'transparent' });
    doc.layers = [];
    const layer = await placeIntoDocument(doc, {
      name: 'red.png',
      buffer: await solid(400, 200, 255, 0, 0),
      linked: true,
      sourceRef: 'red.png',
    });
    expect(layer.kind).toBe('smart');
    expect(layer.placed?.linked).toBe(true);
    expect(layer.placed?.rect).toMatchObject({ width: 100, height: 50 });
    expect(layer.smartSourcePngBase64).toBeTruthy();
    const replaced = await replacePlacedContents(
      doc,
      layer.id,
      'green.png',
      await solid(50, 50, 0, 200, 0),
    );
    expect(replaced.placed?.rect.width).toBe(100);
    expect(replaced.placed?.sourceName).toBe('green.png');
    await expect(
      replacePlacedContents(doc, 'missing', 'x.png', await solid(1, 1, 0, 0, 0)),
    ).rejects.toThrow('not found');
    const stack = await loadFilesIntoStack([
      { name: 'a.png', buffer: await solid(80, 40, 255, 0, 0) },
      { name: 'b.png', buffer: await solid(40, 90, 0, 0, 255) },
    ]);
    expect([stack.width, stack.height, stack.layers.length]).toEqual([80, 90, 2]);
  });

  test('svg rasterises at dpi, eps refuses, url guards refuse', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><rect width="100" height="50" fill="#00f"/></svg>',
    );
    expect((await decodeImportSource('a.svg', svg, { dpi: 192 })).width).toBe(200);
    await expect(
      decodeImportSource('a.eps', Buffer.from('%!PS-Adobe-3.0 EPSF-3.0')),
    ).rejects.toThrow('Ghostscript');
    await expect(importFromUrl('https://u:p@example.com/a.png')).rejects.toThrow('credentials');
    await expect(importFromUrl('file:///etc/passwd')).rejects.toThrow();
  });

  test('verification probes all pass', async () => {
    const result = await verifyImportWorkflows();
    expect(result.failed).toBe(0);
    expect(result.passed).toBe(12);
  }, 30_000);
});
