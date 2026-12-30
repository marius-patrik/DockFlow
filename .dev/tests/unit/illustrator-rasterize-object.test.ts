import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  createDocument,
  defaultAppearance,
  type VectorDocument,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
import {
  applyRasterize,
  planRasterize,
  RASTERIZE_PRESETS,
  type RasterizeOptions,
} from '../../../plugins/vector/functions/illustrator/rasterize-object';
const rect = (id: string, x: number, y: number, width: number, height: number): VectorNode => ({
  kind: 'shape',
  id,
  name: id,
  shape: 'rect',
  x,
  y,
  width,
  height,
  // Stroke-free so preview bounds equal geometry in these fixtures.
  appearance: { items: [], opacity: 1 },
  visible: true,
  locked: false,
  layerId: 'layer-1',
});

const docWith = (nodes: VectorNode[]): VectorDocument => ({ ...createDocument('t'), nodes });

const base: RasterizeOptions = {
  resolutionPpi: 72,
  colorModel: 'rgb',
  background: 'transparent',
  antiAlias: 'art',
};

describe('illustrator rasterize object command (§6/§17)', () => {
  test('presets are screen/medium/high ppi', () => {
    expect(RASTERIZE_PRESETS.map((p) => p.resolutionPpi)).toEqual([72, 150, 300]);
  });

  test('plan resolves bounds, pixels, alpha channels and bytes at 300ppi', () => {
    const doc = docWith([rect('a', 10, 20, 72, 36), rect('b', 82, 20, 36, 72)]);
    const result = planRasterize(doc, ['b', 'a'], { ...base, resolutionPpi: 300 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Stacking order, not request order.
    expect(result.plan.nodeIds).toEqual(['a', 'b']);
    expect(result.plan.bounds).toEqual({ x: 10, y: 20, width: 108, height: 72 });
    expect(result.plan.pixelWidth).toBe(450);
    expect(result.plan.pixelHeight).toBe(300);
    expect(result.plan.channels).toBe(4);
    expect(result.plan.hasAlpha).toBe(true);
    expect(result.plan.estimatedBytes).toBe(450 * 300 * 4);
    expect(result.plan.warnings).toEqual([]);
  });

  test('padding expands bounds; opaque cmyk has no alpha channel', () => {
    const doc = docWith([rect('a', 0, 0, 72, 72)]);
    const result = planRasterize(doc, ['a'], {
      ...base,
      colorModel: 'cmyk',
      background: 'white',
      paddingPt: 6,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.bounds).toEqual({ x: -6, y: -6, width: 84, height: 84 });
    expect(result.plan.pixelWidth).toBe(84);
    expect(result.plan.channels).toBe(4);
    expect(result.plan.hasAlpha).toBe(false);
  });

  test('bitmap packs 1bpp and disables anti-aliasing with a named warning', () => {
    const doc = docWith([rect('a', 0, 0, 72, 72)]);
    const result = planRasterize(doc, ['a'], {
      ...base,
      colorModel: 'bitmap',
      background: 'white',
      antiAlias: 'type',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.antiAlias).toBe('none');
    expect(result.plan.warnings).toContain('bitmap-anti-alias-disabled');
    expect(result.plan.estimatedBytes).toBe(Math.ceil((72 * 72) / 8));
  });

  test('degenerate requests refuse by name, never clamp', () => {
    const doc = docWith([
      rect('a', 0, 0, 72, 72),
      { ...rect('locked', 0, 0, 10, 10), locked: true },
    ]);
    const refusal = (ids: string[], options: RasterizeOptions) => {
      const result = planRasterize(doc, ids, options);
      return result.ok ? 'ok' : result.refusal;
    };
    expect(refusal([], base)).toBe('no-selection');
    expect(refusal(['nope'], base)).toBe('unknown-node');
    expect(refusal(['locked'], base)).toBe('selection-locked');
    expect(refusal(['a'], { ...base, resolutionPpi: 0 })).toBe('invalid-resolution');
    expect(refusal(['a'], { ...base, resolutionPpi: 9999 })).toBe('invalid-resolution');
    expect(refusal(['a'], { ...base, paddingPt: -1 })).toBe('invalid-padding');
    expect(refusal(['a'], { ...base, colorModel: 'bitmap' })).toBe('bitmap-transparent-background');
    expect(refusal(['a'], { ...base, resolutionPpi: 2400, maxPixels: 1000 })).toBe(
      'pixel-cap-exceeded',
    );
    const flat = docWith([rect('flat', 0, 0, 72, 0)]);
    const flatResult = planRasterize(flat, ['flat'], base);
    expect(flatResult.ok ? 'ok' : flatResult.refusal).toBe('empty-bounds');
  });

  test('apply replaces the selection in place with the rendered image', () => {
    const doc = docWith([
      rect('under', 0, 0, 10, 10),
      rect('a', 10, 10, 72, 36),
      rect('b', 82, 10, 36, 36),
      rect('over', 200, 0, 10, 10),
    ]);
    const result = applyRasterize(
      doc,
      ['a', 'b'],
      { ...base, resolutionPpi: 150 },
      'data:image/png;base64,AA==',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.document.nodes.map((n) => n.id)).toEqual(['under', result.imageId, 'over']);
    const image = result.document.nodes[1];
    expect(image?.kind).toBe('image');
    if (image?.kind !== 'image') return;
    expect(image.name).toBe('Rasterized 2 objects');
    expect(image).toMatchObject({
      x: 10,
      y: 10,
      width: 108,
      height: 36,
      embedded: true,
      naturalWidth: 225,
      naturalHeight: 75,
      colorSpace: 'rgb',
      layerId: 'layer-1',
    });
    // Original document untouched.
    expect(doc.nodes).toHaveLength(4);
  });

  test('preview bounds pad for visible stroke so it is not clipped', () => {
    const stroked = { ...rect('a', 0, 0, 72, 72), appearance: defaultAppearance() };
    const result = planRasterize(docWith([stroked]), ['a'], base);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.bounds.width).toBeGreaterThan(72);
    expect(result.plan.bounds.x).toBeLessThan(0);
  });

  test('apply without rendered pixels refuses instead of a placeholder', () => {
    const doc = docWith([rect('a', 0, 0, 72, 72)]);
    const result = applyRasterize(doc, ['a'], base, undefined);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.refusal).toBe('rendered-image-required');
  });
});
